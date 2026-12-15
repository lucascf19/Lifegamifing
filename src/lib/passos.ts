// Passo a passo: regras puras (sem tela, sem banco). Testes em passos.test.ts.
import type { Tarefa, TarefaPasso } from './types'

/** O próximo alarme de passo de uma tarefa: o primeiro passo que falta, se o anterior
 *  já foi feito e ele tem "avisar X min depois do anterior". */
export function proximoAlarmePasso(t: Tarefa): { passo: TarefaPasso; anterior: TarefaPasso; quando: Date } | null {
  if (t.concluida_em || !t.passos?.length) return null
  const i = t.passos.findIndex((p) => !p.feito_em)
  if (i <= 0) return null
  const passo = t.passos[i]
  const anterior = t.passos[i - 1]
  if (passo.intervalo_min == null || !anterior.feito_em) return null
  return { passo, anterior, quando: new Date(new Date(anterior.feito_em).getTime() + passo.intervalo_min * 60_000) }
}

export const INTERVALOS_PASSO = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240] as const

/** "1h30", "45 min", "2h" */
export function textoIntervalo(min: number): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60), m = min % 60
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}

/** Contagem "mm:ss" ou "h:mm:ss" (nunca negativa). */
export function textoContagem(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60
  const mm = String(m).padStart(2, '0'), ss = String(x).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}
