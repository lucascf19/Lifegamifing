// v6 etapa 6: leitura do Health Connect (só Android). Guarda no Supabase só os resumos do dia (saude_dia).
import { Capacitor } from '@capacitor/core'
import { Health, type HealthDataType } from '@capgo/capacitor-health'
import { supabase } from './supabase'
import { isoDia, somaDias, deIsoDia } from './dates'
import { noitePrincipal, type Exercicio, type SessaoSono } from './saude'

const LEITURA: HealthDataType[] = ['steps', 'sleep', 'workouts']
/** Quantos dias para trás cada sincronização relê (o Health Connect pode receber dados atrasados do relógio). */
export const DIAS_SINCRONIA = 7

export const temHealthConnect = () => Capacitor.getPlatform() === 'android'

export async function disponivel(): Promise<{ ok: boolean; motivo?: string }> {
  if (!temHealthConnect()) return { ok: false, motivo: 'Só no app Android.' }
  try {
    const r = await Health.isAvailable()
    return r.available ? { ok: true } : { ok: false, motivo: r.reason ?? 'Health Connect não está instalado ou atualizado.' }
  } catch (e) {
    return { ok: false, motivo: (e as Error).message }
  }
}

/** Pede a permissão de leitura (passos, sono, treinos). Devolve o que foi liberado. */
export async function pedirPermissao(): Promise<HealthDataType[]> {
  const r = await Health.requestAuthorization({ read: LEITURA })
  return r.readAuthorized
}

export async function permitidos(): Promise<HealthDataType[]> {
  const r = await Health.checkAuthorization({ read: LEITURA })
  return r.readAuthorized
}

export const abrirConfiguracoes = () => Health.openHealthConnectSettings()

interface Linha { dia: string; passos?: number | null; sono_inicio?: string | null; sono_fim?: string | null; sono_min?: number | null; exercicios?: Exercicio[] }

/** Lê os últimos dias e grava os resumos. Devolve quantos dias tinham algo. */
export async function sincronizar(userId: string, agora = new Date()): Promise<number> {
  const ok = new Set(await permitidos())
  const primeiro = deIsoDia(isoDia(somaDias(agora, -(DIAS_SINCRONIA - 1))))
  const dias: Record<string, Linha> = {}
  const linha = (dia: string) => (dias[dia] ??= { dia })

  if (ok.has('steps')) {
    // Total por dia agregado pelo próprio Health Connect (respeita a prioridade das fontes, não conta em dobro).
    const r = await Health.queryAggregated({ dataType: 'steps', startDate: primeiro.toISOString(), endDate: agora.toISOString(), bucket: 'day', aggregation: 'sum' })
    for (const s of r.samples) linha(isoDia(new Date(s.startDate))).passos = Math.round(s.values.sum ?? s.value ?? 0)
  }
  if (ok.has('sleep')) {
    const r = await Health.readSamples({ dataType: 'sleep', startDate: somaDias(primeiro, -1).toISOString(), endDate: agora.toISOString(), limit: 200 })
    const sessoes: SessaoSono[] = r.samples.map((s) => ({ inicio: s.startDate, fim: s.endDate, min: Math.round((+new Date(s.endDate) - +new Date(s.startDate)) / 60000) }))
    for (let d = primeiro; d <= agora; d = somaDias(d, 1)) {
      const n = noitePrincipal(sessoes, isoDia(d))
      if (n) Object.assign(linha(isoDia(d)), { sono_inicio: n.inicio, sono_fim: n.fim, sono_min: n.min })
    }
  }
  if (ok.has('workouts')) {
    const r = await Health.queryWorkouts({ startDate: primeiro.toISOString(), endDate: agora.toISOString(), limit: 100, ascending: true })
    for (const w of r.workouts) {
      const e: Exercicio = { id: w.platformId ?? w.startDate, tipo: w.workoutType, inicio: w.startDate, fim: w.endDate, min: Math.round(w.duration / 60), fonte: w.sourceName ?? null }
      ;(linha(isoDia(new Date(w.endDate))).exercicios ??= []).push(e)
    }
  }

  // Regrava os 7 dias inteiros (com vazios), para um treino apagado no relógio sumir daqui também.
  const agoraIso = agora.toISOString()
  const linhas = []
  for (let d = primeiro; d <= agora; d = somaDias(d, 1)) {
    const l = dias[isoDia(d)]
    linhas.push({
      user_id: userId, dia: isoDia(d), passos: l?.passos ?? null, sono_inicio: l?.sono_inicio ?? null, sono_fim: l?.sono_fim ?? null,
      sono_min: l?.sono_min ?? null, exercicios: l?.exercicios ?? [], sincronizado_em: agoraIso,
    })
  }
  const { error } = await supabase.from('saude_dia').upsert(linhas, { onConflict: 'user_id,dia' })
  if (error) throw new Error(error.message)
  return Object.keys(dias).length
}
