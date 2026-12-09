import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import type { Agua, Compromisso, Conclusao, Dose, Heroi, Missao, Ponto, Recompensa, Remedio } from './types'
import { inicioSemana, isoDia, somaDias } from './dates'
import { ouvirAcoesRemedio, reagendarLembretes } from './notify'

interface Dados {
  carregando: boolean
  erro: string | null
  heroi: Heroi | null
  missoes: Missao[]
  compromissos: Compromisso[]
  conclusoes: Conclusao[]
  remedios: Remedio[]
  doses: Dose[]
  agua: Agua[]
  xpTotal: number
  recompensa: Recompensa | null
}

interface Store extends Dados {
  userId: string
  /** Tudo que dá pontos (missões, compromissos, doses, água) — base de HP/MP/streak/gráfico. */
  pontos: Ponto[]
  salvarRemedio: (r: Partial<Remedio> & { nome: string }) => Promise<void>
  apagarRemedio: (id: string) => Promise<void>
  alternarDose: (remedio: string, dia: string, horario: string, forcar?: boolean) => Promise<void>
  beberAgua: (ml: number) => Promise<void>
  desfazerAgua: () => Promise<void>
  salvarConfigAgua: (c: Pick<Heroi, 'meta_agua_ml' | 'agua_lembrete_h' | 'agua_inicio' | 'agua_fim'>) => Promise<void>
  recarregar: () => Promise<void>
  criarHeroi: (nome: string, classe: string) => Promise<void>
  salvarMissao: (m: Partial<Missao> & { titulo: string; tipo: Missao['tipo'] }) => Promise<void>
  apagarMissao: (id: string) => Promise<void>
  alternarMissao: (id: string, dia: string) => Promise<void>
  salvarCompromisso: (c: Partial<Compromisso> & { titulo: string; inicio: string }) => Promise<void>
  apagarCompromisso: (id: string) => Promise<void>
  alternarCompromisso: (id: string, dia: string) => Promise<void>
  salvarRecompensa: (titulo: string, meta: number) => Promise<void>
  resgatarRecompensa: () => Promise<void>
  aviso: string | null
  avisar: (t: string) => void
}

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore fora do StoreProvider')
  return s
}

function falhou(e: { message: string } | null) {
  if (e) throw new Error(e.message)
}

export function StoreProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [d, setD] = useState<Dados>({
    carregando: true, erro: null, heroi: null, missoes: [], compromissos: [],
    conclusoes: [], remedios: [], doses: [], agua: [], xpTotal: 0, recompensa: null,
  })
  const [aviso, setAviso] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const avisar = useCallback((t: string) => {
    setAviso(t)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAviso(null), 2600)
  }, [])

  const recarregar = useCallback(async () => {
    try {
      const hoje = new Date()
      const desde = isoDia(somaDias(hoje, -120))
      const compDe = somaDias(hoje, -7).toISOString()
      const compAte = somaDias(hoje, 60).toISOString()
      const semana = isoDia(inicioSemana(hoje))

      const [h, m, c, cc, xp, r, rm, ds, ag] = await Promise.all([
        supabase.from('heroi').select('*').maybeSingle(),
        supabase.from('missoes').select('*').eq('arquivada', false).order('created_at'),
        supabase.from('compromissos').select('*').gte('inicio', compDe).lte('inicio', compAte).order('inicio'),
        supabase.from('conclusoes').select('*').gte('dia', desde).order('dia', { ascending: false }).limit(5000),
        supabase.rpc('xp_total'),
        supabase.from('recompensas').select('*').eq('semana', semana).maybeSingle(),
        supabase.from('remedios').select('*').eq('ativo', true).order('created_at'),
        supabase.from('doses').select('id,remedio_id,dia,horario,tomado_em,xp,hp,mp').gte('dia', desde).limit(5000),
        supabase.from('agua').select('id,dia,ml,xp,hp,created_at').gte('dia', desde).order('created_at').limit(5000),
      ])
      for (const x of [h, m, c, cc, xp, r, rm, ds, ag]) falhou(x.error)

      const novo: Dados = {
        carregando: false, erro: null,
        heroi: h.data as Heroi | null,
        missoes: (m.data ?? []) as Missao[],
        compromissos: (c.data ?? []) as Compromisso[],
        conclusoes: (cc.data ?? []) as Conclusao[],
        xpTotal: (xp.data as number) ?? 0,
        recompensa: r.data as Recompensa | null,
        remedios: (rm.data ?? []) as Remedio[],
        doses: (ds.data ?? []) as Dose[],
        agua: (ag.data ?? []) as Agua[],
      }
      setD(novo)
      reagendarLembretes(novo).catch((e) => console.warn('lembretes', e))
    } catch (e) {
      setD((x) => ({ ...x, carregando: false, erro: (e as Error).message }))
    }
  }, [])

  useEffect(() => {
    recarregar()
    // Recarrega quando o app volta para a frente (virou o dia, etc.)
    const onVis = () => document.visibilityState === 'visible' && recarregar()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [recarregar, userId])

  const acao = useCallback(
    async (fn: () => Promise<void>, ok?: string) => {
      try {
        await fn()
        await recarregar()
        if (ok) avisar(ok)
      } catch (e) {
        avisar('⚠ ' + (e as Error).message)
        throw e
      }
    },
    [recarregar, avisar],
  )

  const pontos = useMemo<Ponto[]>(() => [
    ...d.conclusoes,
    ...d.doses,
    ...d.agua.map((a) => ({ dia: a.dia, xp: a.xp, hp: a.hp, mp: 0 })),
  ], [d.conclusoes, d.doses, d.agua])

  const alternarDose = useCallback(async (remedio: string, dia: string, horario: string, forcar = false) => {
    try {
      const r = await supabase.rpc('alternar_dose', { p_remedio: remedio, p_dia: dia, p_horario: horario, p_forcar: forcar })
      falhou(r.error)
      await recarregar()
      if (r.data) avisar('💊 Dose registrada!')
    } catch (e) {
      avisar('⚠ ' + (e as Error).message)
    }
  }, [recarregar, avisar])

  // Botões "Tomei" / "Adiar" das notificações de remédio
  useEffect(() => {
    let parar: (() => void) | undefined
    ouvirAcoesRemedio((remedioId, horario, acao) => {
      if (acao === 'tomei') alternarDose(remedioId, isoDia(), horario, true)
    }).then((f) => { parar = f })
    return () => parar?.()
  }, [alternarDose])

  const store = useMemo<Store>(() => ({
    ...d,
    userId,
    pontos,
    alternarDose,
    salvarRemedio: (r) =>
      acao(async () => {
        const { id, user_id: _u, created_at: _c, ...campos } = r
        const res = id
          ? await supabase.from('remedios').update(campos).eq('id', id)
          : await supabase.from('remedios').insert(campos)
        falhou(res.error)
      }, r.id ? 'Remédio atualizado!' : 'Remédio cadastrado!'),
    apagarRemedio: (id) =>
      acao(async () => falhou((await supabase.from('remedios').update({ ativo: false }).eq('id', id)).error), 'Remédio removido.'),
    beberAgua: async (ml) => {
      const meta = d.heroi?.meta_agua_ml ?? 2000
      const antes = d.agua.filter((a) => a.dia === isoDia()).reduce((s, a) => s + a.ml, 0)
      await acao(async () => falhou((await supabase.rpc('beber_agua', { p_ml: ml, p_dia: isoDia() })).error),
        antes < meta && antes + ml >= meta ? '💧 Meta de água batida! +20 XP' : `💧 +${ml} ml`)
    },
    desfazerAgua: () =>
      acao(async () => {
        const hoje = d.agua.filter((a) => a.dia === isoDia())
        const ultimo = hoje[hoje.length - 1]
        if (ultimo) falhou((await supabase.from('agua').delete().eq('id', ultimo.id)).error)
      }, 'Último copo desfeito.'),
    salvarConfigAgua: (c) =>
      acao(async () => falhou((await supabase.from('heroi').update(c).eq('user_id', userId)).error), 'Configuração de água salva!'),
    aviso,
    avisar,
    recarregar,
    criarHeroi: (nome, classe) =>
      acao(async () => falhou((await supabase.from('heroi').insert({ user_id: userId, nome, classe })).error)),
    salvarMissao: (m) =>
      acao(async () => {
        const { id, user_id: _u, created_at: _c, ...campos } = m
        const r = id
          ? await supabase.from('missoes').update(campos).eq('id', id)
          : await supabase.from('missoes').insert(campos)
        falhou(r.error)
      }, m.id ? 'Missão atualizada!' : 'Nova missão aceita!'),
    apagarMissao: (id) =>
      acao(async () => falhou((await supabase.from('missoes').delete().eq('id', id)).error), 'Missão removida.'),
    alternarMissao: async (id, dia) => {
      const missao = d.missoes.find((x) => x.id === id)
      // Otimista: marca na hora, para a tela não "travar".
      const antes = d.conclusoes
      const marcada = antes.some((c) => c.missao_id === id && c.dia === dia)
      setD((x) => ({
        ...x,
        conclusoes: marcada
          ? x.conclusoes.filter((c) => !(c.missao_id === id && c.dia === dia))
          : [{ id: 'tmp', user_id: userId, missao_id: id, compromisso_id: null, dia, xp: 0, hp: 0, mp: 0, created_at: '' }, ...x.conclusoes],
      }))
      try {
        const r = await supabase.rpc('alternar_missao', { p_missao: id, p_dia: dia })
        falhou(r.error)
        await recarregar()
        if (r.data) avisar(missao?.tipo === 'jornada' ? '★ Jornada concluída! Buff ativo por 24h' : '✔ Missão cumprida!')
      } catch (e) {
        setD((x) => ({ ...x, conclusoes: antes }))
        avisar('⚠ ' + (e as Error).message)
      }
    },
    salvarCompromisso: (c) =>
      acao(async () => {
        const { id, user_id: _u, created_at: _c, ...campos } = c
        const r = id
          ? await supabase.from('compromissos').update(campos).eq('id', id)
          : await supabase.from('compromissos').insert(campos)
        falhou(r.error)
      }, c.id ? 'Compromisso atualizado!' : 'Compromisso na agenda!'),
    apagarCompromisso: (id) =>
      acao(async () => falhou((await supabase.from('compromissos').delete().eq('id', id)).error), 'Compromisso removido.'),
    alternarCompromisso: (id, dia) =>
      acao(async () => falhou((await supabase.rpc('alternar_compromisso', { p_compromisso: id, p_dia: dia })).error)),
    salvarRecompensa: (titulo, meta) =>
      acao(async () => {
        const semana = isoDia(inicioSemana())
        falhou((await supabase.from('recompensas').upsert({ semana, titulo, meta_xp: meta }, { onConflict: 'user_id,semana' })).error)
      }, 'Recompensa da semana definida!'),
    resgatarRecompensa: () =>
      acao(async () => {
        if (!d.recompensa) return
        falhou((await supabase.from('recompensas').update({ resgatada_em: new Date().toISOString() }).eq('id', d.recompensa.id)).error)
      }, '🎁 Recompensa resgatada! Aproveite.'),
  }), [d, userId, aviso, avisar, recarregar, acao, pontos, alternarDose])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
