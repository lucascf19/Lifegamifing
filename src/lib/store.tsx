import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import type { AgendaLink, Agua, Compromisso, Conclusao, Config, Dose, Etiqueta, Heroi, Lembrete, Parceria, Humor, Medida, Missao, MissaoExcecao, MissaoRegra, OrigemHumor, Ponto, MetaRecompensa, IdeiaRecompensa, PeriodoRecompensa, Recompensa, Registro, Remedio, Sentimento, Tarefa } from './types'
import { inicioSemana, isoDia, somaDias } from './dates'
import { limparNotifDose, limparNotifTarefa, ouvirAcoesItens, ouvirAcoesRemedio, reagendarLembretes } from './notify'
import { calcularAdiamento, textoData } from './adiar'
import { cfg } from './game'
import { pedirAcao } from './ponte'
import { soltarConfete } from '../components/Confete'
import { soltarFesta } from '../components/Festa'
import { limiteMissao, limiteTarefa, sugestaoFeito } from './motorApp'
import { horarioNoDia } from './game'
import { escudosAgora } from './motor'
import { perdidosNoEscudo, type Perdido } from './escudoAvisos'

function desligouEscudo(p: Perdido[]) {
  const base = 'Modo Recuperação desligado. As notificações do resto de hoje voltaram.'
  if (!p.length) return base
  const nomes = p.slice(0, 3).map((x) => (x.hora ? x.hora + ' ' : '') + x.titulo).join(', ')
  return `${base} Já passou hoje sem aviso: ${nomes}${p.length > 3 ? ` e mais ${p.length - 3}` : ''}.`
}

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
  /** Recompensas v10 (semana e mês), do mês passado para cá. */
  metas: MetaRecompensa[]
  ideias: IdeiaRecompensa[]
  registros: Registro[]
  tarefas: Tarefa[]
  humores: Humor[]
  medidas: Medida[]
  escudos: string[]
  agendaLink: AgendaLink | null
  /** v6: pastas das tarefas */
  etiquetas: Etiqueta[]
  /** v6: agenda do casal. `compromissos` são só os MEUS (Início, lembretes, XP, conflitos);
   *  os do parceiro ficam aqui e só aparecem no Calendário. */
  parceria: Parceria | null
  compromissosParceiro: Compromisso[]
  /** v8: meus lembretes + os do parceiro (agenda do casal) */
  lembretes: Lembrete[]
}

export interface PedidoHumor { origem: OrigemHumor; referencia: string | null }

interface Store extends Dados {
  userId: string
  /** Tudo que dá pontos (missões, compromissos, doses, água) — base de HP/MP/streak/gráfico. */
  pontos: Ponto[]
  salvarRemedio: (r: Partial<Remedio> & { nome: string }) => Promise<void>
  apagarRemedio: (id: string) => Promise<void>
  alternarDose: (remedio: string, dia: string, horario: string, forcar?: boolean) => Promise<void>
  beberAgua: (ml: number) => Promise<void>
  desfazerAgua: () => Promise<void>
  salvarConfigAgua: (c: Pick<Heroi, 'meta_agua_ml' | 'agua_lembrete_h' | 'agua_inicio' | 'agua_fim'>, copo?: number) => Promise<void>
  definirCompra: (remedio: string, data?: string) => Promise<void>
  pularDose: (remedio: string, dia: string, horario: string) => Promise<void>
  /** Dose aberta pela notificação (pergunta o que fazer) */
  doseAberta: { remedioId: string; dia: string; horario: string } | null
  fecharDose: () => void
  reporEstoque: (remedio: string, qtd: number) => Promise<void>
  recarregar: () => Promise<void>
  criarHeroi: (nome: string, classe: string, config?: Config) => Promise<void>
  salvarMissao: (m: Partial<Missao> & { titulo: string; tipo: Missao['tipo'] }) => Promise<void>
  apagarMissao: (id: string) => Promise<void>
  alternarMissao: (id: string, dia: string) => Promise<void>
  /** `paraParceiro`: evento novo que já nasce no nome do parceiro ("amor, anota pra mim"). */
  salvarCompromisso: (c: Partial<Compromisso> & { titulo: string; inicio: string }, paraParceiro?: boolean) => Promise<void>
  /** Agenda do casal: passa o evento para o outro (meu → dele; dele → meu). */
  transferirEvento: (id: string) => Promise<void>
  apagarCompromisso: (id: string) => Promise<void>
  salvarLembrete: (l: Partial<Lembrete> & { titulo: string; dia: string }) => Promise<void>
  apagarLembrete: (id: string) => Promise<void>
  alternarCompromisso: (id: string, dia: string) => Promise<void>
  salvarEtiqueta: (e: Partial<Etiqueta> & { nome: string }) => Promise<void>
  apagarEtiqueta: (id: string) => Promise<void>
  convidarParceiro: (email: string) => Promise<void>
  responderParceria: (aceitar: boolean) => Promise<void>
  encerrarParceria: () => Promise<void>
  /** Salva os degraus de um período. Linha vazia apaga o degrau (se não foi resgatado). */
  salvarMetas: (periodo: PeriodoRecompensa, inicio: string, linhas: { titulo: string; meta_xp: number | null }[]) => Promise<void>
  resgatarMeta: (m: MetaRecompensa) => Promise<void>
  /** Copia as recompensas de um período para outro (sem o "resgatada"). */
  renovarMetas: (periodo: PeriodoRecompensa, de: string, para: string) => Promise<void>
  salvarIdeia: (titulo: string) => Promise<void>
  apagarIdeia: (id: string) => Promise<void>
  aviso: string | null
  avisar: (t: string, ms?: number) => void
  // v3
  alternarItem: (tipo: 'refeicao' | 'higiene', item: string) => Promise<void>
  registrarSono: (inicio: Date, fim: Date) => Promise<void>
  apagarRegistro: (id: string) => Promise<void>
  salvarTarefa: (t: Partial<Tarefa> & { titulo: string; prazo: Tarefa['prazo'] }) => Promise<void>
  apagarTarefa: (id: string) => Promise<void>
  alternarTarefa: (id: string) => Promise<void>
  /** Item atrasado que acabou de ser marcado: oferece "fiz antes e esqueci de anotar". */
  feitoAtrasado: FeitoAtrasado | null
  fecharFeitoAtrasado: () => void
  /** Grava quando foi feito de verdade (feito_em). */
  registrarFeitoAntes: (f: FeitoAtrasado, quando: Date) => Promise<void>
  /** Adia conforme Herói › Ajustes (ou abre a tarefa se for "perguntar") */
  adiarTarefa: (id: string) => Promise<void>
  /** v11: grava a ordem manual (ids de um mesmo dia, na ordem nova) */
  ordenarTarefas: (ids: string[]) => Promise<void>
  /** Muda só a data (null = sem data). A hora fica; a ordem manual zera (vai pro fim do novo dia). */
  moverTarefa: (id: string, data: string | null) => Promise<void>
  /** Rotina: "não vou fazer" só nesse dia */
  pularRotina: (missao: string, dia: string) => Promise<void>
  /** Rotina: mudar dia/hora só desta vez */
  moverRotina: (missao: string, dia: string, novoDia: string, novoHorario: string | null) => Promise<void>
  /** Rotina: volta ao normal nesse dia */
  desfazerExcecao: (excecaoId: string) => Promise<void>
  pedidoHumor: PedidoHumor | null
  pedirHumor: (origem: OrigemHumor, referencia?: string | null) => void
  responderHumor: (s: Sentimento | null) => Promise<void>
  registrarMedidas: (m: { peso: number | null; gordura: number | null; massa_magra: number | null; cintura: number | null }) => Promise<void>
  salvarHeroi: (c: Partial<Pick<Heroi, 'nome' | 'classe' | 'altura_cm'>>) => Promise<void>
  salvarConfig: (c: Config) => Promise<void>
  alternarEscudo: () => Promise<void>
  criarLinkAgenda: (esconder: boolean) => Promise<void>
  apagarLinkAgenda: () => Promise<void>
}

export interface FeitoAtrasado { tipo: 'tarefa' | 'missao' | 'compromisso'; id: string; dia: string; titulo: string; sugestao: Date }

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
    conclusoes: [], remedios: [], doses: [], agua: [], xpTotal: 0, metas: [], ideias: [],
    registros: [], tarefas: [], humores: [], medidas: [], escudos: [], agendaLink: null,
    etiquetas: [], parceria: null, compromissosParceiro: [], lembretes: [],
  })
  const [pedidoHumor, setPedidoHumor] = useState<PedidoHumor | null>(null)
  const [doseAberta, setDoseAberta] = useState<{ remedioId: string; dia: string; horario: string } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [feitoAtrasado, setFeitoAtrasado] = useState<FeitoAtrasado | null>(null)
  const timerFeito = useRef<number | undefined>(undefined)
  // Padrão: "fiz agora". Só em item atrasado aparece, por uns segundos, a opção "fiz antes".
  const oferecerFeitoAntes = useCallback((f: FeitoAtrasado) => {
    setFeitoAtrasado(f)
    window.clearTimeout(timerFeito.current)
    timerFeito.current = window.setTimeout(() => setFeitoAtrasado(null), 12000)
  }, [])
  const timer = useRef<number | undefined>(undefined)

  const avisar = useCallback((t: string, ms = 2600) => {
    setAviso(t)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAviso(null), ms)
  }, [])

  const recarregar = useCallback(async () => {
    try {
      const hoje = new Date()
      const desde = isoDia(somaDias(hoje, -120))
      const compDe = somaDias(hoje, -7).toISOString()
      const compAte = somaDias(hoje, 60).toISOString()
      const semana = isoDia(inicioSemana(hoje))

      // v5: histórico de regras. Se a migração v5 ainda não rodou, a tabela não existe: segue sem ela.
      // v6: idem para etiquetas e agenda do casal.
      const etqP = supabase.from('etiquetas').select('id,nome,cor,ordem').order('ordem').order('nome')
      const parP = supabase.rpc('minha_parceria')
      const lemP = supabase.from('lembretes').select('*').order('dia')
      // v10: recompensas em degraus. Sem a migração, cai na tabela antiga (só leitura).
      const mesPassado = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)
      const metasP = supabase.from('metas_recompensa').select('*').gte('inicio', isoDia(somaDias(mesPassado, -7))).order('inicio')
      const ideiasP = supabase.from('recompensa_ideias').select('id,titulo,created_at').order('created_at', { ascending: false })
      const regrasP = supabase.from('missao_regras').select('missao_id,vale_desde,energia,peso,horario,tolerancia_min')
      const [h, m, c, cc, xp, r, rm, ds, ag] = await Promise.all([
        supabase.from('heroi').select('*').maybeSingle(),
        supabase.from('missoes').select('*').eq('arquivada', false).order('created_at'),
        supabase.from('compromissos').select('*').or(`and(inicio.gte."${compDe}",inicio.lte."${compAte}"),repete.not.is.null`).order('inicio'),
        supabase.from('conclusoes').select('*').gte('dia', desde).order('dia', { ascending: false }).limit(5000),
        supabase.rpc('xp_total'),
        supabase.from('recompensas').select('*').eq('semana', semana).maybeSingle(),
        supabase.from('remedios').select('*').eq('ativo', true).order('created_at'),
        supabase.from('doses').select('id,remedio_id,dia,horario,tomado_em,pulada,xp,hp,mp').gte('dia', desde).limit(5000),
        supabase.from('agua').select('id,dia,ml,xp,hp,created_at').gte('dia', desde).order('created_at').limit(5000),
      ])
      const [rg, tf, hm, md, es, lk, ex] = await Promise.all([
        supabase.from('registros').select('id,dia,tipo,item,minutos,inicio,fim,xp,hp,mp,created_at').gte('dia', desde).order('created_at').limit(5000),
        supabase.from('tarefas').select('*').order('created_at'),
        supabase.from('humores').select('id,dia,sentimento,origem,referencia,created_at').gte('dia', desde).order('created_at', { ascending: false }).limit(3000),
        supabase.from('medidas').select('*').order('dia', { ascending: false }).limit(500),
        supabase.from('escudos').select('dia').gte('dia', desde),
        supabase.from('agenda_links').select('token,esconder_titulos').maybeSingle(),
        supabase.from('missao_excecoes').select('id,missao_id,dia,novo_dia,novo_horario')
          .or(`dia.gte.${desde},novo_dia.gte.${desde}`).limit(2000),
      ])
      const rgr = await regrasP
      const regras = (rgr.error ? [] : rgr.data ?? []) as MissaoRegra[]
      const [etq, par, lem, mtR, idR] = await Promise.all([etqP, parP, lemP, metasP, ideiasP])
      const antiga = r.data as Recompensa | null
      const metas = (mtR.error
        ? (antiga ? [{ id: antiga.id, user_id: antiga.user_id, periodo: 'semana', inicio: antiga.semana, nivel: 1, titulo: antiga.titulo, meta_xp: antiga.meta_xp, resgatada_em: antiga.resgatada_em }] : [])
        : mtR.data ?? []) as MetaRecompensa[]
      const parceria = ((par.error ? [] : par.data ?? []) as Parceria[])[0] ?? null
      const todosComp = (c.data ?? []) as Compromisso[]
      for (const x of [h, m, c, cc, xp, r, rm, ds, ag, rg, tf, hm, md, es, lk, ex]) falhou(x.error)
      const excecoes = (ex.data ?? []) as MissaoExcecao[]

      const novo: Dados = {
        carregando: false, erro: null,
        heroi: h.data as Heroi | null,
        missoes: ((m.data ?? []) as Missao[]).map((mi) => ({ ...mi, excecoes: excecoes.filter((e) => e.missao_id === mi.id), regras: regras.filter((r) => r.missao_id === mi.id) })),
        compromissos: todosComp.filter((x) => x.user_id === userId),
        compromissosParceiro: parceria?.status === 'aceita' ? todosComp.filter((x) => x.user_id === parceria.outro_id) : [],
        etiquetas: (etq.error ? [] : etq.data ?? []) as Etiqueta[],
        lembretes: ((lem.error ? [] : lem.data ?? []) as Lembrete[])
          .filter((x) => x.user_id === userId || (parceria?.status === 'aceita' && x.user_id === parceria.outro_id)),
        parceria,
        conclusoes: (cc.data ?? []) as Conclusao[],
        xpTotal: (xp.data as number) ?? 0,
        metas,
        ideias: (idR.error ? [] : idR.data ?? []) as IdeiaRecompensa[],
        remedios: (rm.data ?? []) as Remedio[],
        doses: (ds.data ?? []) as Dose[],
        agua: (ag.data ?? []) as Agua[],
        registros: (rg.data ?? []) as Registro[],
        tarefas: (tf.data ?? []) as Tarefa[],
        humores: (hm.data ?? []) as Humor[],
        medidas: (md.data ?? []) as Medida[],
        escudos: (es.data ?? []).map((e: { dia: string }) => e.dia),
        agendaLink: lk.data as AgendaLink | null,
      }
      setD(novo)
      reagendarLembretes(novo).catch((e) => console.warn('lembretes', e))
    } catch (e) {
      setD((x) => ({ ...x, carregando: false, erro: (e as Error).message }))
    }
  }, [userId])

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
    ...d.registros,
    ...d.tarefas.filter((t) => t.concluida_em).map((t) => ({ dia: isoDia(new Date(t.concluida_em!)), xp: t.xp, hp: t.hp, mp: t.mp })),
    ...d.medidas.map((m) => ({ dia: m.dia, xp: m.xp, hp: 0, mp: 0 })),
  ], [d.conclusoes, d.doses, d.agua, d.registros, d.tarefas, d.medidas])

  const pedirHumor = useCallback((origem: OrigemHumor, referencia: string | null = null) => {
    setPedidoHumor({ origem, referencia })
  }, [])

  const alternarDose = useCallback(async (remedio: string, dia: string, horario: string, forcar = false) => {
    try {
      const r = await supabase.rpc('alternar_dose', { p_remedio: remedio, p_dia: dia, p_horario: horario, p_forcar: forcar })
      falhou(r.error)
      if (r.data) limparNotifDose(remedio, dia, horario)
      await recarregar()
      if (r.data) avisar('💊 Dose registrada!')
    } catch (e) {
      avisar('⚠ ' + (e as Error).message)
    }
  }, [recarregar, avisar])

  const pularDose = useCallback(async (remedio: string, dia: string, horario: string) => {
    try {
      falhou((await supabase.rpc('pular_dose', { p_remedio: remedio, p_dia: dia, p_horario: horario })).error)
      limparNotifDose(remedio, dia, horario)
      await recarregar()
      avisar('Ok, dose de hoje marcada como “não vou tomar”.')
    } catch (e) { avisar('⚠ ' + (e as Error).message) }
  }, [recarregar, avisar])

  // Botões da notificação de remédio: Tomar agora / Não vou hoje / (tocar) abrir
  // Botões das notificações de tarefa / compromisso / missão / refeição
  const dRef = useRef(d)
  dRef.current = d
  const itensRef = useRef<{ alternarTarefa?: (id: string) => Promise<void>; adiarTarefa?: (id: string) => Promise<void>; alternarMissao?: (id: string, dia: string) => Promise<void>; alternarCompromisso?: (id: string, dia: string) => Promise<void>; alternarItem?: (t: 'refeicao' | 'higiene', i: string) => Promise<void> }>({})
  useEffect(() => ouvirAcoesItens((tipo, ref, ac, dia) => {
    const x = dRef.current, f = itensRef.current
    if (tipo === 'tarefa') {
      const t = x.tarefas.find((y) => y.id === ref)
      if (ac === 'feito') { if (t && !t.concluida_em) f.alternarTarefa?.(ref) }
      else if (ac === 'adiar') f.adiarTarefa?.(ref)
      else pedirAcao('tarefa:' + ref)
    } else if (ac === 'feito') {
      if (tipo === 'missao' && !x.conclusoes.some((c) => c.missao_id === ref && c.dia === dia)) f.alternarMissao?.(ref, dia)
      if (tipo === 'compromisso' && !x.conclusoes.some((c) => c.compromisso_id === ref && c.dia === dia)) f.alternarCompromisso?.(ref, dia)
      if (tipo === 'refeicao' && !x.registros.some((r) => r.dia === isoDia() && r.tipo === 'refeicao' && r.item === ref)) f.alternarItem?.('refeicao', ref)
    }
  }), [])

  useEffect(() => {
    let parar: (() => void) | undefined
    ouvirAcoesRemedio((remedioId, dia, horario, a) => {
      if (a === 'tomei') alternarDose(remedioId, dia, horario, true)
      else if (a === 'pular') pularDose(remedioId, dia, horario)
      else setDoseAberta({ remedioId, dia, horario })
    }).then((f) => { parar = f })
    return () => parar?.()
  }, [alternarDose, pularDose])

  const store = useMemo<Store>(() => ({
    ...d,
    userId,
    pontos,
    alternarDose,
    salvarRemedio: (r) =>
      acao(async () => {
        const { id, user_id: _u, created_at: _c, tarefa_compra: _t, ...campos } = r as Remedio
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
    salvarConfigAgua: (c, copo) =>
      acao(async () => {
        const extra = copo ? { config: { ...(d.heroi?.config ?? {}), copo_ml: copo } } : {}
        falhou((await supabase.from('heroi').update({ ...c, ...extra }).eq('user_id', userId)).error)
      }, 'Configuração de água salva!'),
    definirCompra: (remedio, data) =>
      acao(async () => falhou((await supabase.rpc('definir_compra', { p_remedio: remedio, p_data: data ?? null })).error), '🛒 Compra marcada na agenda!'),
    pularDose,
    doseAberta,
    fecharDose: () => setDoseAberta(null),
    reporEstoque: (remedio, qtd) =>
      acao(async () => falhou((await supabase.rpc('repor_estoque', { p_remedio: remedio, p_qtd: qtd })).error), `📦 +${qtd} no estoque!`),
    aviso,
    avisar,
    recarregar,
    criarHeroi: (nome, classe, config) =>
      acao(async () => falhou((await supabase.from('heroi').insert({ user_id: userId, nome, classe, ...(config ? { config } : {}) })).error)),
    salvarMissao: (m) =>
      acao(async () => {
        const { id, user_id: _u, created_at: _c, excecoes: _e, regras: _r, ...campos } = m
        const r = id
          ? await supabase.from('missoes').update(campos).eq('id', id)
          : await supabase.from('missoes').insert(campos)
        falhou(r.error)
      }, m.id ? 'Missão atualizada!' : 'Nova missão aceita!'),
    pularRotina: (missao, dia) =>
      acao(async () => falhou((await supabase.from('missao_excecoes')
        .upsert({ missao_id: missao, dia, novo_dia: null, novo_horario: null }, { onConflict: 'missao_id,dia' })).error),
      'Ok, hoje não. A rotina volta normal na próxima vez.'),
    moverRotina: (missao, dia, novoDia, novoHorario) =>
      acao(async () => falhou((await supabase.from('missao_excecoes')
        .upsert({ missao_id: missao, dia, novo_dia: novoDia, novo_horario: novoHorario }, { onConflict: 'missao_id,dia' })).error),
      `Mudado só desta vez para ${textoData(novoDia, novoHorario)}.`),
    desfazerExcecao: (id) =>
      acao(async () => falhou((await supabase.from('missao_excecoes').delete().eq('id', id)).error), 'Voltou ao normal.'),
    apagarMissao: (id) =>
      acao(async () => falhou((await supabase.from('missoes').delete().eq('id', id)).error), 'Missão removida.'),
    alternarMissao: async (id, dia) => {
      const missao = d.missoes.find((x) => x.id === id)
      // Otimista: marca na hora, para a tela não "travar".
      const antes = d.conclusoes
      const marcada = antes.some((c) => c.missao_id === id && c.dia === dia)
      if (!marcada) soltarConfete()
      setD((x) => ({
        ...x,
        conclusoes: marcada
          ? x.conclusoes.filter((c) => !(c.missao_id === id && c.dia === dia))
          : [{ id: 'tmp', user_id: userId, missao_id: id, compromisso_id: null, dia, xp: 0, hp: 0, mp: 0, created_at: new Date().toISOString(), feito_em: null }, ...x.conclusoes],
      }))
      try {
        const r = await supabase.rpc('alternar_missao', { p_missao: id, p_dia: dia })
        falhou(r.error)
        await recarregar()
        if (r.data) {
          avisar('✔ Hábito cumprido!'); pedirHumor('habito', missao?.titulo ?? null)
          if (missao && new Date() > limiteMissao(missao, dia))
            oferecerFeitoAntes({ tipo: 'missao', id, dia, titulo: missao.titulo, sugestao: sugestaoFeito(dia, horarioNoDia(missao, dia)) })
        }
      } catch (e) {
        setD((x) => ({ ...x, conclusoes: antes }))
        avisar('⚠ ' + (e as Error).message)
      }
    },
    salvarCompromisso: (c, paraParceiro = false) =>
      acao(async () => {
        const { id, user_id: _u, created_at: _c, ...campos } = c
        if (id) { falhou((await supabase.from('compromissos').update(campos).eq('id', id)).error); return }
        const r = await supabase.from('compromissos').insert(campos).select('id').single()
        falhou(r.error)
        if (paraParceiro) falhou((await supabase.rpc('transferir_evento', { p_compromisso: (r.data as { id: string }).id })).error)
      }, c.id ? 'Evento atualizado!' : paraParceiro ? `Evento anotado para ${d.parceria?.outro_nome ?? 'o parceiro'}!` : 'Evento na agenda!'),
    transferirEvento: (id) =>
      acao(async () => {
        const r = await supabase.rpc('transferir_evento', { p_compromisso: id })
        falhou(r.error)
      }, 'Evento passado de nome! ↔'),
    salvarEtiqueta: ({ id, nome, cor, ordem }) =>
      acao(async () => {
        const campos = { nome: nome.trim(), ...(cor ? { cor } : {}), ...(ordem !== undefined ? { ordem } : {}) }
        falhou((id ? await supabase.from('etiquetas').update(campos).eq('id', id) : await supabase.from('etiquetas').insert(campos)).error)
      }),
    apagarEtiqueta: (id) =>
      acao(async () => falhou((await supabase.from('etiquetas').delete().eq('id', id)).error), 'Etiqueta apagada. As tarefas ficaram sem etiqueta.'),
    convidarParceiro: (email) =>
      acao(async () => falhou((await supabase.rpc('convidar_parceiro', { p_email: email })).error), 'Convite enviado! Ele aparece quando a pessoa abrir o app.'),
    responderParceria: (aceitar) =>
      acao(async () => falhou((await supabase.rpc('responder_parceria', { p_aceitar: aceitar })).error), aceitar ? '👥 Agenda compartilhada!' : 'Convite recusado.'),
    encerrarParceria: () =>
      acao(async () => falhou((await supabase.rpc('encerrar_parceria')).error), 'Agenda deixou de ser compartilhada.'),
    salvarLembrete: (l) =>
      acao(async () => {
        const campos = { titulo: l.titulo.trim(), dia: l.dia, hora: l.hora || null, repete: l.repete ?? null, notas: l.notas?.trim() || null }
        falhou((l.id ? await supabase.from('lembretes').update(campos).eq('id', l.id) : await supabase.from('lembretes').insert(campos)).error)
      }, l.id ? 'Lembrete atualizado!' : '🔔 Lembrete anotado!'),
    apagarLembrete: (id) =>
      acao(async () => falhou((await supabase.from('lembretes').delete().eq('id', id)).error), 'Lembrete apagado.'),
    apagarCompromisso: (id) =>
      acao(async () => falhou((await supabase.from('compromissos').delete().eq('id', id)).error), 'Compromisso removido.'),
    alternarCompromisso: async (id, dia) => {
      if (!d.conclusoes.some((c) => c.compromisso_id === id && c.dia === dia)) soltarConfete()
      try {
        const r = await supabase.rpc('alternar_compromisso', { p_compromisso: id, p_dia: dia })
        falhou(r.error)
        await recarregar()
        if (r.data) {
          avisar('🛡 Compromisso cumprido! +10 XP')
          const comp = d.compromissos.find((c) => c.id === id)
          pedirHumor('compromisso', comp?.titulo ?? null)
          // Atrasado = passou 1 h do fim do evento naquele dia sem marcar.
          if (comp) {
            const h = new Date(comp.inicio)
            const hhmm = `${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}`
            const inicioDia = sugestaoFeito(dia, hhmm)
            const [y, mo, dd] = dia.split('-').map(Number)
            const limite = new Date(y, mo - 1, dd, h.getHours(), h.getMinutes() + comp.duracao_min + 60)
            if (new Date() > limite) oferecerFeitoAntes({ tipo: 'compromisso', id, dia, titulo: comp.titulo, sugestao: inicioDia })
          }
        }
      } catch (e) { avisar('⚠ ' + (e as Error).message) }
    },
    feitoAtrasado,
    fecharFeitoAtrasado: () => { window.clearTimeout(timerFeito.current); setFeitoAtrasado(null) },
    registrarFeitoAntes: (f, quando) =>
      acao(async () => {
        window.clearTimeout(timerFeito.current); setFeitoAtrasado(null)
        const q = (quando > new Date() ? new Date() : quando).toISOString()
        falhou((f.tipo === 'tarefa'
          ? await supabase.from('tarefas').update({ feito_em: q }).eq('id', f.id)
          : await supabase.from('conclusoes').update({ feito_em: q }).eq(f.tipo === 'missao' ? 'missao_id' : 'compromisso_id', f.id).eq('dia', f.dia)).error)
      }, f.tipo === 'compromisso' ? '🕘 Anotado: feito antes.' : '🕘 Anotado: feito antes. O atraso foi recalculado.'),
    alternarItem: async (tipo, item) => {
      try {
        const r = await supabase.rpc('alternar_item', { p_tipo: tipo, p_item: item, p_dia: isoDia() })
        falhou(r.error)
        await recarregar()
        if (r.data) avisar(tipo === 'refeicao' ? '🍽 Refeição registrada! +8 HP' : '🪥 Feito! +4 HP')
      } catch (e) { avisar('⚠ ' + (e as Error).message) }
    },
    registrarSono: (inicio, fim) =>
      acao(async () => falhou((await supabase.rpc('registrar_sono', { p_inicio: inicio.toISOString(), p_fim: fim.toISOString(), p_dia: isoDia(fim) })).error), '🌙 Sono registrado!'),
    apagarRegistro: (id) =>
      acao(async () => falhou((await supabase.from('registros').delete().eq('id', id)).error), 'Registro apagado.'),
    salvarTarefa: (t) =>
      acao(async () => {
        const { id, concluida_em: _c, xp: _x, hp: _h, mp: _m, created_at: _ca, anterior: _a, ...campos } = t
        const r = id
          ? await supabase.from('tarefas').update(campos).eq('id', id)
          : await supabase.from('tarefas').insert(campos)
        falhou(r.error)
      }, t.id ? 'Tarefa atualizada!' : 'Tarefa anotada!'),
    apagarTarefa: (id) =>
      acao(async () => falhou((await supabase.from('tarefas').delete().eq('id', id)).error), 'Tarefa removida.'),
    alternarTarefa: async (id) => {
      const t = d.tarefas.find((x) => x.id === id)
      if (t && !t.concluida_em) soltarConfete(t.prazo === 'longo')
      try {
        const r = await supabase.rpc('alternar_tarefa', { p_tarefa: id })
        falhou(r.error)
        if (r.data) limparNotifTarefa(id)
        await recarregar()
        if (r.data) {
          avisar(t?.prazo === 'longo' ? '★ Tarefa de longo prazo! +25% XP por 24h' : t?.repete ? '✔ Concluída! A próxima já está marcada 🔁' : '✔ Tarefa concluída!')
          pedirHumor('tarefa', t?.titulo ?? null)
          const lim = t ? limiteTarefa(t) : null
          if (t && lim && new Date() > lim)
            oferecerFeitoAntes({ tipo: 'tarefa', id, dia: t.data_limite!, titulo: t.titulo, sugestao: sugestaoFeito(t.data_limite!, t.hora) })
        }
      } catch (e) { avisar('⚠ ' + (e as Error).message) }
    },
    adiarTarefa: async (id) => {
      const t = d.tarefas.find((x) => x.id === id)
      if (!t) return
      const nova = calcularAdiamento(cfg(d.heroi?.config).adiar_para, t, d.compromissos, d.tarefas)
      if (!nova) { pedirAcao('tarefa:' + id); return }
      try {
        falhou((await supabase.from('tarefas').update({ data_limite: nova.data, hora: nova.hora }).eq('id', id)).error)
        limparNotifTarefa(id)
        await recarregar()
        avisar(`⏭ “${t.titulo}” adiada para ${textoData(nova.data, nova.hora)}`, 4000)
      } catch (e) { avisar('⚠ ' + (e as Error).message) }
    },
    ordenarTarefas: async (ids) => {
      const pos = new Map(ids.map((id, i) => [id, i]))
      const antes = d.tarefas
      // Otimista: a lista já fica na ordem nova enquanto grava.
      setD((x) => ({ ...x, tarefas: x.tarefas.map((t) => (pos.has(t.id) ? { ...t, ordem: pos.get(t.id)! } : t)) }))
      try {
        const rs = await Promise.all(ids.map((id, i) => supabase.from('tarefas').update({ ordem: i }).eq('id', id)))
        const erro = rs.find((r) => r.error)?.error
        if (erro) throw new Error(/ordem/.test(erro.message) ? 'A ordem manual ainda não está ativa no banco (falta a atualização v11).' : erro.message)
      } catch (e) {
        setD((x) => ({ ...x, tarefas: antes }))
        avisar('⚠ ' + (e as Error).message, 4000)
      }
    },
    moverTarefa: async (id, data) => {
      const t = d.tarefas.find((x) => x.id === id)
      if (!t) return
      const campos: Record<string, unknown> = { data_limite: data }
      if (!data) campos.hora = null
      if ('ordem' in t) campos.ordem = null
      try {
        falhou((await supabase.from('tarefas').update(campos).eq('id', id)).error)
        limparNotifTarefa(id)
        await recarregar()
        avisar(data ? `📅 “${t.titulo}” ficou para ${textoData(data, t.hora)}` : `“${t.titulo}” ficou sem data`, 3500)
      } catch (e) { avisar('⚠ ' + (e as Error).message) }
    },
    pedidoHumor,
    pedirHumor,
    responderHumor: async (sent) => {
      const p = pedidoHumor
      setPedidoHumor(null)
      if (p?.origem === 'diario') localStorage.setItem('humor-diario', isoDia())
      if (!sent || !p) return
      await acao(async () => falhou((await supabase.from('humores').insert({ dia: isoDia(), sentimento: sent, origem: p.origem, referencia: p.referencia })).error), 'Humor anotado. Obrigado por contar!')
    },
    registrarMedidas: async (m) => {
      try {
        const r = await supabase.rpc('registrar_medidas', { p_dia: isoDia(), p_peso: m.peso, p_gordura: m.gordura, p_massa: m.massa_magra, p_cintura: m.cintura })
        falhou(r.error)
        await recarregar()
        avisar(r.data ? '📏 Missão semanal cumprida! +30 XP' : '📏 Medidas salvas!')
      } catch (e) { avisar('⚠ ' + (e as Error).message); throw e }
    },
    salvarHeroi: (c) =>
      acao(async () => falhou((await supabase.from('heroi').update(c).eq('user_id', userId)).error), 'Herói atualizado!'),
    salvarConfig: (c) =>
      acao(async () => falhou((await supabase.from('heroi').update({ config: c }).eq('user_id', userId)).error), 'Configuração salva!'),
    alternarEscudo: async () => {
      const hoje = isoDia()
      const tem = d.escudos.includes(hoje)
      if (!tem && escudosAgora(d.escudos, hoje).saldo < 1) {
        avisar('Sem escudo agora. Você ganha 1 toda segunda (guarda até 2).')
        return
      }
      const perdidos = tem ? perdidosNoEscudo([hoje], hoje, new Date(), d.compromissos, d.lembretes, userId) : []
      await acao(async () => falhou((tem
        ? await supabase.from('escudos').delete().eq('dia', hoje)
        : await supabase.from('escudos').insert({ dia: hoje })).error))
      if (tem) avisar(desligouEscudo(perdidos), perdidos.length ? 7000 : 2600)
      else avisar('🛡 Dia de folga: hoje não conta. Nada tira energia, nenhuma notificação toca e a sequência está protegida.', 4000)
    },
    criarLinkAgenda: (esconder) =>
      acao(async () => {
        if (d.agendaLink) falhou((await supabase.from('agenda_links').update({ esconder_titulos: esconder }).eq('token', d.agendaLink.token)).error)
        else falhou((await supabase.from('agenda_links').insert({ esconder_titulos: esconder })).error)
      }, 'Link da agenda pronto!'),
    apagarLinkAgenda: () =>
      acao(async () => falhou((await supabase.from('agenda_links').delete().eq('user_id', userId)).error), 'Link desativado. Quem tinha o link não vê mais nada.'),
    salvarMetas: (periodo, inicio, linhas) =>
      acao(async () => {
        const existentes = d.metas.filter((m) => m.periodo === periodo && m.inicio === inicio)
        const cheias = linhas.map((l, i) => ({ ...l, nivel: i + 1 })).filter((l) => l.titulo.trim())
        if (cheias.length) {
          falhou((await supabase.from('metas_recompensa').upsert(
            cheias.map((l) => ({ periodo, inicio, nivel: l.nivel, titulo: l.titulo.trim(), meta_xp: periodo === 'semana' ? l.meta_xp : null })),
            { onConflict: 'user_id,periodo,inicio,nivel' },
          )).error)
        }
        const sobra = existentes.filter((m) => !m.resgatada_em && !cheias.some((l) => l.nivel === m.nivel)).map((m) => m.id)
        if (sobra.length) falhou((await supabase.from('metas_recompensa').delete().in('id', sobra)).error)
      }, periodo === 'semana' ? 'Recompensas da semana salvas!' : 'Recompensas do mês salvas!'),
    resgatarMeta: async (m) => {
      await acao(async () => {
        falhou((await supabase.from('metas_recompensa').update({ resgatada_em: new Date().toISOString() }).eq('id', m.id)).error)
      })
      soltarFesta(m.titulo, m.periodo)
    },
    renovarMetas: (periodo, de, para) =>
      acao(async () => {
        const velhas = d.metas.filter((m) => m.periodo === periodo && m.inicio === de)
        if (!velhas.length) return
        falhou((await supabase.from('metas_recompensa').upsert(
          velhas.map((m) => ({ periodo, inicio: para, nivel: m.nivel, titulo: m.titulo, meta_xp: m.meta_xp })),
          { onConflict: 'user_id,periodo,inicio,nivel', ignoreDuplicates: true },
        )).error)
      }, '🔁 Recompensas renovadas!'),
    salvarIdeia: (titulo) =>
      acao(async () => falhou((await supabase.from('recompensa_ideias').insert({ titulo: titulo.trim() })).error), '💡 Ideia guardada!'),
    apagarIdeia: (id) =>
      acao(async () => falhou((await supabase.from('recompensa_ideias').delete().eq('id', id)).error)),
  }), [d, userId, aviso, avisar, recarregar, acao, pontos, alternarDose, pularDose, doseAberta, pedidoHumor, pedirHumor, feitoAtrasado, oferecerFeitoAntes])
  itensRef.current = store

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
