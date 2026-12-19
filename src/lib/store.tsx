import { disponivel, pedirPermissao, sincronizar, temHealthConnect } from './healthConnect'
import type { SaudeDia } from './saude'
import { gastosAPreencher } from './preencherGasto'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import type { AgendaLink, Agua, Compromisso, Conclusao, Config, Dose, Etiqueta, Heroi, Lembrete, Parceria, Humor, Medida, Missao, MissaoExcecao, MissaoRegra, OrigemHumor, Ponto, MetaRecompensa, IdeiaRecompensa, PeriodoRecompensa, Recompensa, Registro, Remedio, Sentimento, Tarefa, TarefaPasso, PassoRascunho, Conta, ContaMes, ContaParte, ContaTipo } from './types'
import { competenciaDe, mesesFaltando, vencimentoOriginal } from './financeiro'
import { inicioSemana, isoDia, somaDias } from './dates'
import { limparNotifDose, limparNotifTarefa, ouvirAcoesItens, ouvirAcoesRemedio, reagendarLembretes } from './notify'
import { calcularAdiamento, textoData } from './adiar'
import { cfg } from './game'
import { pedirAcao } from './ponte'
import { soltarConfete } from '../components/Confete'
import { cancelarCronometro } from './cronometro'
import { soltarFesta } from '../components/Festa'
import { limiteMissao, limiteTarefa, motorLigado, sugestaoFeito } from './motorApp'
import { RECARGA_PADRAO, ajustarGasto, chaveItem, contar, itemEvento, itemMissao, itemTarefa, podePerguntar, textoMudanca, textoResultado, type ItemResultado, type Resposta } from './aprendizado'
import { HIGIENE, REFEICOES } from './game'
import { horarioNoDia } from './game'
import { escudosAgora } from './motor'
import { perdidosNoEscudo, type Perdido } from './escudoAvisos'
import { mesmaFoto, montarFotoDia, opcoesDoLink, type FotoDia, type OpcoesLink } from './fotoDia'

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
  /** v16: o banco já tem a tabela de passos? */
  temPassos: boolean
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
  /** v12: Financeiro. `financeiroAtivo` = a migração v12 já está no banco. */
  financeiroAtivo: boolean
  contaTipos: ContaTipo[]
  contas: Conta[]
  contaMeses: ContaMes[]
  /** v13: partes dos meses (quem paga quanto). `casalFinanceiro` = a v13 está no banco. */
  contaPartes: ContaParte[]
  casalFinanceiro: boolean
  /** v27: a coluna contas.responsavel ("quem paga") já está no banco. */
  contaResponsavel: boolean
  /** v6 etapa 6: resumos do Health Connect (vazio sem a migração v26). */
  saude: SaudeDia[]
}

export interface PedidoHumor {
  origem: OrigemHumor; referencia: string | null
  /** v6 etapa 4: janela única de resultado + pergunta de cansaço (Modo RPG). */
  item?: ItemResultado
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
  /** `comidoEm`: refeição marcada depois do horário, com a hora em que a pessoa disse que comeu. */
  alternarItem: (tipo: 'refeicao' | 'higiene', item: string, comidoEm?: Date) => Promise<void>
  /** v22: liga/desliga "não vou comer" numa refeição de hoje. */
  pularRefeicao: (item: string) => Promise<void>
  registrarSono: (inicio: Date, fim: Date) => Promise<void>
  /** v6: check-in do sono (qualidade 0–4 e como acordou). */
  registrarNoite: (inicio: Date, fim: Date, qualidade: number, corpo: boolean, cabeca: boolean) => Promise<void>
  /** v6 etapa 6: pede a permissão do Health Connect, liga e sincroniza. */
  conectarSaude: () => Promise<void>
  desligarSaude: () => Promise<void>
  sincronizarSaude: (silencioso?: boolean) => Promise<void>
  apagarRegistro: (id: string) => Promise<void>
  /** Com `passos`, grava também o passo a passo (lista final, na ordem). Sem `passos`, não mexe neles. */
  salvarTarefa: (t: Partial<Omit<Tarefa, 'passos'>> & { titulo: string; prazo: Tarefa['prazo']; passos?: PassoRascunho[] }) => Promise<void>
  /** v16: marca/desmarca um passo. O último passo conclui a tarefa. */
  alternarPasso: (passoId: string) => Promise<void>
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
  /** v6 etapa 4: responde a janela de resultado. Devolve o texto do que mudou (ou null se nada foi respondido). */
  /** `valor`: o gasto escolhido direto (item que estava sem gasto). */
  responderResultado: (corpo: Resposta | null, cabeca: Resposta | null, s: Sentimento | null, valor?: number | null) => Promise<string | null>
  fecharResultado: () => void
  /** v6 etapa 4 (resumo da noite): "cansou menos/mais" num item já feito. Devolve o texto do que mudou. */
  ajustarItem: (item: ItemResultado, r: Resposta) => Promise<string | null>
  registrarMedidas: (m: { peso: number | null; gordura: number | null; massa_magra: number | null; cintura: number | null }) => Promise<void>
  salvarHeroi: (c: Partial<Pick<Heroi, 'nome' | 'classe' | 'altura_cm'>>) => Promise<void>
  salvarConfig: (c: Config, silencioso?: boolean) => Promise<void>
  alternarEscudo: () => Promise<void>
  criarLinkAgenda: (esconder: boolean, opcoes: OpcoesLink) => Promise<void>
  apagarLinkAgenda: () => Promise<void>
  // v12: Financeiro
  /** Cria um tipo (ou devolve o existente com o mesmo nome) e devolve o id. */
  salvarTipoConta: (nome: string) => Promise<string>
  renomearTipoConta: (id: string, nome: string) => Promise<void>
  /** As contas desse tipo ficam sem tipo (não são apagadas). */
  apagarTipoConta: (id: string) => Promise<void>
  salvarConta: (c: Partial<Conta> & { nome: string; dia_vencimento: number }) => Promise<void>
  apagarConta: (id: string) => Promise<void>
  /** Um toque: paga hoje ↔ não paga. O valor pode ficar para depois. */
  alternarPagamento: (mesId: string) => Promise<void>
  /** `partes`: a divisão do mês (substitui a anterior); [] = sem divisão; undefined = não mexe. */
  salvarMesConta: (mesId: string, campos: Partial<Pick<ContaMes, 'valor' | 'pago_em' | 'pago_por' | 'vencimento_manual'>>,
    partes?: { pessoa: string; valor: number | null; pago_em: string | null }[]) => Promise<void>
}

/** Grava a lista final de passos de uma tarefa: apaga os que saíram, atualiza os que ficaram e cria os novos.
 *  Passo novo em tarefa já concluída entra como feito (a tarefa continua concluída). */
async function gravarPassos(tarefaId: string, passos: PassoRascunho[], antes?: Tarefa) {
  const ficam = new Set(passos.filter((p) => p.id).map((p) => p.id!))
  const sairam = (antes?.passos ?? []).filter((p) => !ficam.has(p.id)).map((p) => p.id)
  if (sairam.length) falhou((await supabase.from('tarefa_passos').delete().in('id', sairam)).error)
  const campos = (p: PassoRascunho, i: number) => ({ ordem: i, titulo: p.titulo.trim(), peso: p.peso, intervalo_min: p.intervalo_min, cronometro: p.cronometro })
  const rs = await Promise.all(passos.map((p, i) => p.id
    ? supabase.from('tarefa_passos').update(campos(p, i)).eq('id', p.id)
    : supabase.from('tarefa_passos').insert({ ...campos(p, i), tarefa_id: tarefaId, feito_em: antes?.concluida_em ?? null })))
  for (const r of rs) falhou(r.error)
}

export interface FeitoAtrasado { tipo: 'tarefa' | 'missao' | 'compromisso'; id: string; dia: string; titulo: string; sugestao: Date }

const Ctx = createContext<Store | null>(null)

const TIPOS_PADRAO = ['Casa', 'Cartão', 'Outros']

/**
 * v12: carrega o Financeiro e cria os meses que faltam (do mês inicial até o mês que vem).
 * A conta do que falta é feita aqui no aparelho, com o que já veio do banco: na maioria das
 * aberturas não falta nada e não há escrita nenhuma. Sem a migração v12, devolve vazio.
 */
type DadosFin = Pick<Dados, 'financeiroAtivo' | 'contaTipos' | 'contas' | 'contaMeses' | 'contaPartes' | 'casalFinanceiro' | 'contaResponsavel'>
async function carregarFinanceiro(hoje: string, userId: string): Promise<DadosFin> {
  const vazio: DadosFin = { financeiroAtivo: false, contaTipos: [], contas: [], contaMeses: [], contaPartes: [], casalFinanceiro: false, contaResponsavel: false }
  // Com parceria (v13), vêm também as contas compartilhadas do outro, seus meses e os tipos delas.
  const partesP = supabase.from('conta_partes').select('id,conta_mes_id,pessoa,valor,pago_em')
  const respP = supabase.from('contas').select('responsavel').limit(1)
  const [t, c, m] = await Promise.all([
    supabase.from('conta_tipos').select('id,user_id,nome,ordem').order('ordem').order('nome'),
    supabase.from('contas').select('*').order('dia_vencimento').order('nome'),
    supabase.from('conta_meses').select('id,user_id,conta_id,competencia,vencimento_original,vencimento_manual,valor,pago_em,pago_por').order('competencia'),
  ])
  if (t.error || c.error || m.error) return vazio
  let tipos = (t.data ?? []) as ContaTipo[]
  const contas = (c.data ?? []) as Conta[]
  let meses = (m.data ?? []) as ContaMes[]
  if (!tipos.some((x) => x.user_id === userId)) {
    // (o índice único é por nome sem maiúsculas; se outro aparelho criou ao mesmo tempo, só falha e segue)
    const r = await supabase.from('conta_tipos').insert(TIPOS_PADRAO.map((nome, ordem) => ({ nome, ordem }))).select('id,user_id,nome,ordem')
    if (!r.error) tipos = [...tipos, ...((r.data ?? []) as ContaTipo[])]
  }
  const novos = mesesFaltando(contas, meses, hoje)
  if (novos.length) {
    // ignoreDuplicates: se outro aparelho criou o mesmo mês ao mesmo tempo, não dá erro.
    const r = await supabase.from('conta_meses').upsert(novos, { onConflict: 'conta_id,competencia', ignoreDuplicates: true })
      .select('id,user_id,conta_id,competencia,vencimento_original,vencimento_manual,valor,pago_em,pago_por')
    if (!r.error) meses = [...meses, ...((r.data ?? []) as ContaMes[])]
  }
  const pt = await partesP
  const resp = await respP
  // números chegam como string do Postgres (numeric)
  const num = (v: unknown) => (v == null ? null : Number(v))
  return {
    financeiroAtivo: true, contaTipos: tipos,
    contas: contas.map((x) => ({ ...x, compartilhada: !!x.compartilhada, valor_padrao: num(x.valor_padrao) })),
    contaMeses: meses.map((x) => ({ ...x, valor: num(x.valor) })),
    casalFinanceiro: !pt.error,
    contaResponsavel: !resp.error,
    contaPartes: ((pt.error ? [] : pt.data ?? []) as ContaParte[]).map((x) => ({ ...x, valor: num(x.valor) })),
  }
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore fora do StoreProvider')
  return s
}

const CHAVE_SAUDE = 'saude-sincronizado'

/** Tira o item da lista de "gasto sugerido, falta confirmar". */
function semSugestao(c: Config, chave: string): Config {
  return c.gasto_sugerido?.includes(chave) ? { ...c, gasto_sugerido: c.gasto_sugerido.filter((x) => x !== chave) } : c
}

function falhou(e: { message: string } | null) {
  if (e) throw new Error(e.message)
}

export function StoreProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [d, setD] = useState<Dados>({
    carregando: true, erro: null, heroi: null, missoes: [], compromissos: [],
    conclusoes: [], remedios: [], doses: [], agua: [], xpTotal: 0, metas: [], ideias: [],
    registros: [], tarefas: [], temPassos: false, humores: [], medidas: [], escudos: [], agendaLink: null,
    etiquetas: [], parceria: null, compromissosParceiro: [], lembretes: [],
    financeiroAtivo: false, contaTipos: [], contas: [], contaMeses: [], contaPartes: [], casalFinanceiro: false, contaResponsavel: false, saude: [],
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
      const finP = carregarFinanceiro(isoDia(hoje), userId)
      // v16: passo a passo. Sem a migração, segue sem passos.
      const passosP = supabase.from('tarefa_passos').select('id,tarefa_id,ordem,titulo,peso,intervalo_min,cronometro,feito_em').order('ordem')
      const saudeP = supabase.from('saude_dia').select('dia,passos,sono_inicio,sono_fim,sono_min,exercicios,sincronizado_em').gte('dia', desde).order('dia')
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
        supabase.from('registros').select('*').gte('dia', desde).order('created_at').limit(5000),
        supabase.from('tarefas').select('*').order('created_at'),
        supabase.from('humores').select('id,dia,sentimento,origem,referencia,created_at').gte('dia', desde).order('created_at', { ascending: false }).limit(3000),
        supabase.from('medidas').select('*').order('dia', { ascending: false }).limit(500),
        supabase.from('escudos').select('dia').gte('dia', desde),
        supabase.from('agenda_links').select('*').maybeSingle(),
        supabase.from('missao_excecoes').select('id,missao_id,dia,novo_dia,novo_horario')
          .or(`dia.gte.${desde},novo_dia.gte.${desde}`).limit(2000),
      ])
      const psr = await passosP
      const passos = (psr.error ? [] : psr.data ?? []) as TarefaPasso[]
      const sdr = await saudeP
      const rgr = await regrasP
      const regras = (rgr.error ? [] : rgr.data ?? []) as MissaoRegra[]
      const [etq, par, lem, mtR, idR, fin] = await Promise.all([etqP, parP, lemP, metasP, ideiasP, finP])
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
        tarefas: ((tf.data ?? []) as Tarefa[]).map((t) => {
          const ps = passos.filter((p) => p.tarefa_id === t.id)
          return ps.length ? { ...t, passos: ps } : t
        }),
        temPassos: !psr.error,
        humores: (hm.data ?? []) as Humor[],
        medidas: (md.data ?? []) as Medida[],
        escudos: (es.data ?? []).map((e: { dia: string }) => e.dia),
        agendaLink: lk.data as AgendaLink | null,
        saude: (sdr.error ? [] : sdr.data ?? []) as SaudeDia[],
        ...fin,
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

  // v6 etapa 6: com o Health Connect ligado, sincroniza ao abrir/voltar ao app (no máximo a cada 15 min).
  const saudeLigada = !!d.heroi?.config?.saude?.ligado
  const sincronizandoSaude = useRef(false)
  const sincronizarSaude = useCallback(async (silencioso = true) => {
    if (!temHealthConnect() || sincronizandoSaude.current) return
    sincronizandoSaude.current = true
    try {
      const n = await sincronizar(userId)
      localStorage.setItem(CHAVE_SAUDE, String(Date.now()))
      await recarregar()
      if (!silencioso) avisar(n ? `❤ Health Connect: ${n} ${n === 1 ? 'dia' : 'dias'} com dados.` : '❤ Health Connect: nada novo nos últimos 7 dias.')
    } catch (e) {
      if (!silencioso) avisar('⚠ Health Connect: ' + (e as Error).message)
      else console.warn('health connect', e)
    } finally {
      sincronizandoSaude.current = false
    }
  }, [userId, recarregar, avisar])
  useEffect(() => {
    if (!saudeLigada || d.carregando) return
    const talvez = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - Number(localStorage.getItem(CHAVE_SAUDE) ?? 0) < 15 * 60_000) return
      sincronizarSaude(true)
    }
    talvez()
    document.addEventListener('visibilitychange', talvez)
    return () => document.removeEventListener('visibilitychange', talvez)
  }, [saudeLigada, d.carregando, sincronizarSaude])

  // Uma vez por conta (Modo RPG): itens sem gasto recebem a sugestão; a 1ª conclusão de cada um pede confirmação.
  const preenchendo = useRef(false)
  useEffect(() => {
    const h = d.heroi
    if (d.carregando || d.erro || !h || !motorLigado(h.config) || h.config.gasto_preenchido_em || preenchendo.current) return
    preenchendo.current = true
    ;(async () => {
      try {
        const lista = gastosAPreencher({ ...d, config: h.config, userId }, new Date())
        const grupos = new Map<string, string[]>()
        for (const p of lista) {
          const k = `${p.tabela}|${p.gasto}`
          grupos.set(k, [...(grupos.get(k) ?? []), p.id])
        }
        for (const [k, ids] of grupos) {
          const [tabela, gasto] = k.split('|')
          for (let i = 0; i < ids.length; i += 100)
            falhou((await supabase.from(tabela).update({ gasto: Number(gasto) }).in('id', ids.slice(i, i + 100))).error)
        }
        const chaves = [...new Set([...(h.config.gasto_sugerido ?? []), ...lista.map((p) => p.chave)])]
        falhou((await supabase.from('heroi').update({ config: { ...h.config, gasto_sugerido: chaves, gasto_preenchido_em: isoDia() } }).eq('user_id', userId)).error)
        await recarregar()
        if (lista.length) avisar(`💡 Coloquei um gasto sugerido em ${lista.length} ${lista.length === 1 ? 'item' : 'itens'} que estavam sem. Na 1ª vez que concluir cada um, confirmo com você.`, 6000)
      } catch (e) {
        console.warn('preencher gastos', e)
        preenchendo.current = false
      }
    })()
  }, [d, userId, recarregar, avisar])

  // v17: mantém o "print do dia" do link só-leitura em dia. Regrava só quando muda algo (ou virou o dia).
  const fotoEnviada = useRef<FotoDia | null>(null)
  useEffect(() => {
    const lk = d.agendaLink
    if (d.carregando || d.erro || !lk || lk.opcoes === undefined) return  // sem link ou sem a migração v17
    const t = window.setTimeout(async () => {
      const foto = montarFotoDia(d, opcoesDoLink(lk.opcoes), lk.esconder_titulos, userId)
      if (mesmaFoto(foto, fotoEnviada.current)) return
      const { error } = await supabase.from('agenda_links').update({ foto, foto_em: foto.gerada_em }).eq('token', lk.token)
      if (error) console.warn('foto do dia', error.message)
      else fotoEnviada.current = foto
    }, 1500)
    return () => window.clearTimeout(t)
  }, [d, userId])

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

  /** Depois que uma tarefa é concluída (pelo check dela ou pelo último passo). */
  const depoisDeConcluir = (t: Tarefa) => {
    cancelarCronometro(t.id)
    concluiu('tarefa', itemTarefa(t, dRef.current.heroi?.config),
      '✔ Tarefa concluída!',
      t.prazo === 'longo' ? '★ Longo prazo: +25% XP por 24h' : t.repete ? 'A próxima já está marcada 🔁' : '')
    const lim = limiteTarefa(t)
    if (lim && new Date() > lim)
      oferecerFeitoAntes({ tipo: 'tarefa', id: t.id, dia: t.data_limite!, titulo: t.titulo, sugestao: sugestaoFeito(t.data_limite!, t.hora) })
  }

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

  /** v6 etapa 4: grava o novo gasto do item (ou a recarga da rotina) junto com a config, e recarrega. */
  const gravarAjuste = useCallback(async (item: ItemResultado, novo: number, config: Config) => {
    const rotina = item.tipo === 'refeicao' || item.tipo === 'higiene' || item.tipo === 'treino'
    if (novo !== item.gasto && !rotina) {
      const tabela = item.tipo === 'tarefa' ? 'tarefas' : item.tipo === 'missao' ? 'missoes' : 'compromissos'
      const q = supabase.from(tabela).update({ gasto: novo })
      // Tarefa que repete: a próxima (já criada) também muda.
      falhou((await (item.tipo === 'tarefa' ? q.or(`id.eq.${item.id},anterior.eq.${item.id}`) : q.eq('id', item.id))).error)
    }
    const c = rotina && novo !== item.gasto ? { ...config, recarga: { ...config.recarga, [item.id]: novo } } : config
    if (c !== dRef.current.heroi?.config) falhou((await supabase.from('heroi').update({ config: c }).eq('user_id', userId)).error)
    await recarregar()
  }, [userId, recarregar])

  /**
   * v6 etapa 4: depois de concluir algo. Com o Modo RPG, mostra o resultado: numa janela com a pergunta
   * de cansaço enquanto o app aprende aquele item (no máximo 5 por dia), senão num aviso curto.
   * Sem o Modo RPG, segue a pergunta de humor de antes.
   */
  const concluiu = useCallback((origem: OrigemHumor, item: ItemResultado | null, padrao: string, extra = '') => {
    const c = dRef.current.heroi?.config
    if (item && motorLigado(c)) {
      const k = chaveItem(item)
      if (c?.gasto_sugerido?.includes(k) || podePerguntar(c?.aprendizado, k, isoDia())) {
        setPedidoHumor({ origem, referencia: item.titulo, item })
        if (extra) avisar(extra)
      } else avisar(textoResultado(item) + (extra ? ` ${extra}` : ''), 4500)
      return
    }
    avisar(extra || padrao)
    if (origem !== 'diario') setPedidoHumor({ origem, referencia: item?.titulo ?? null })
  }, [avisar])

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
  const itensRef = useRef<{ alternarTarefa?: (id: string) => Promise<void>; alternarPasso?: (id: string) => Promise<void>; adiarTarefa?: (id: string) => Promise<void>; alternarMissao?: (id: string, dia: string) => Promise<void>; alternarCompromisso?: (id: string, dia: string) => Promise<void>; alternarItem?: (t: 'refeicao' | 'higiene', i: string) => Promise<void> }>({})
  useEffect(() => ouvirAcoesItens((tipo, ref, ac, dia) => {
    const x = dRef.current, f = itensRef.current
    if (tipo === 'passo') {
      const t = x.tarefas.find((y) => y.passos?.some((p) => p.id === ref))
      const p = t?.passos?.find((q) => q.id === ref)
      if (ac === 'feito') { if (p && !p.feito_em) f.alternarPasso?.(ref) }
      else if (t) pedirAcao('tarefa:' + t.id)
    } else if (tipo === 'tarefa') {
      const t = x.tarefas.find((y) => y.id === ref)
      if (ac === 'feito') { if (t && !t.concluida_em) f.alternarTarefa?.(ref) }
      else if (ac === 'adiar') f.adiarTarefa?.(ref)
      else pedirAcao('tarefa:' + ref)
    } else if (ac === 'feito') {
      if (tipo === 'missao' && !x.conclusoes.some((c) => c.missao_id === ref && c.dia === dia)) f.alternarMissao?.(ref, dia)
      if (tipo === 'compromisso' && !x.conclusoes.some((c) => c.compromisso_id === ref && c.dia === dia)) f.alternarCompromisso?.(ref, dia)
      if (tipo === 'refeicao' && !x.registros.some((r) => r.dia === isoDia() && r.tipo === 'refeicao' && r.item === ref && !r.pulada)) f.alternarItem?.('refeicao', ref)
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
          concluiu('habito', missao ? itemMissao(missao, dRef.current.heroi?.config) : null, '✔ Hábito cumprido!')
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
          const comp = d.compromissos.find((c) => c.id === id)
          // Só o dono do evento tem gasto nele (o do parceiro segue a pergunta de humor).
          concluiu('compromisso', comp && comp.user_id === userId
            ? itemEvento(comp)
            : null, '🛡 Compromisso cumprido! +10 XP')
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
    alternarItem: async (tipo, item, comidoEm) => {
      try {
        const r = await supabase.rpc('alternar_item', { p_tipo: tipo, p_item: item, p_dia: isoDia() })
        falhou(r.error)
        if (r.data && comidoEm)
          falhou((await supabase.from('registros').update({ inicio: comidoEm.toISOString() })
            .eq('dia', isoDia()).eq('tipo', tipo).eq('item', item).eq('pulada', false)).error)
        await recarregar()
        if (r.data) {
          const rec = dRef.current.heroi?.config?.recarga?.[item] ?? RECARGA_PADRAO[tipo]
          const nome = [...REFEICOES, ...HIGIENE].find((x) => x.id === item)?.nome ?? item
          const c = dRef.current.heroi?.config
          if (motorLigado(c))
            concluiu(tipo === 'refeicao' ? 'tarefa' : 'habito', { tipo, id: item, titulo: nome, alvo: 'hp', gasto: rec, recupera: true, xp: tipo === 'refeicao' ? 5 : 3 }, '')
          else avisar(tipo === 'refeicao' ? '🍽 Refeição registrada! +8 HP' : '🪥 Feito! +4 HP')
        }
      } catch (e) { avisar('⚠ ' + (e as Error).message) }
    },
    pularRefeicao: async (item) => {
      try {
        const r = await supabase.rpc('pular_refeicao', { p_item: item, p_dia: isoDia() })
        falhou(r.error)
        await recarregar()
        avisar(r.data ? '🙅 Anotado: não vai comer. Só o dano mínimo.' : 'Aviso desfeito.')
      } catch (e) { avisar('⚠ ' + (e as Error).message) }
    },
    registrarSono: (inicio, fim) =>
      acao(async () => falhou((await supabase.rpc('registrar_sono', { p_inicio: inicio.toISOString(), p_fim: fim.toISOString(), p_dia: isoDia(fim) })).error), '🌙 Sono registrado!'),
    sincronizarSaude,
    conectarSaude: async () => {
      const disp = await disponivel()
      if (!disp.ok) { avisar('⚠ ' + (disp.motivo ?? 'Health Connect indisponível.'), 4000); return }
      const ok = await pedirPermissao()
      if (!ok.length) { avisar('Nenhuma permissão liberada. Dá para liberar depois nas configurações do Health Connect.', 4000); return }
      const c = d.heroi?.config ?? {}
      falhou((await supabase.from('heroi').update({ config: { ...c, saude: { ...c.saude, ligado: true } } }).eq('user_id', userId)).error)
      await sincronizarSaude(false)
    },
    desligarSaude: () => {
      const c = d.heroi?.config ?? {}
      return acao(async () => falhou((await supabase.from('heroi').update({ config: { ...c, saude: { ...c.saude, ligado: false } } }).eq('user_id', userId)).error),
        'Health Connect desligado. Os resumos já gravados ficam, mas não contam mais.')
    },
    registrarNoite: (inicio, fim, qualidade, corpo, cabeca) =>
      acao(async () => falhou((await supabase.rpc('registrar_noite', {
        p_inicio: inicio.toISOString(), p_fim: fim.toISOString(), p_dia: isoDia(fim),
        p_qualidade: qualidade, p_corpo: corpo, p_cabeca: cabeca,
      })).error), '🌙 Bom dia! Noite registrada.'),
    apagarRegistro: (id) =>
      acao(async () => falhou((await supabase.from('registros').delete().eq('id', id)).error), 'Registro apagado.'),
    salvarTarefa: (t) =>
      acao(async () => {
        const { id, concluida_em: _c, xp: _x, hp: _h, mp: _m, created_at: _ca, anterior: _a, passos, ...campos } = t
        let tid = id
        if (id) falhou((await supabase.from('tarefas').update(campos).eq('id', id)).error)
        else {
          const r = await supabase.from('tarefas').insert(campos).select('id').single()
          falhou(r.error)
          tid = (r.data as { id: string }).id
        }
        if (passos && tid) await gravarPassos(tid, passos, d.tarefas.find((x) => x.id === tid))
      }, t.id ? 'Tarefa atualizada!' : 'Tarefa anotada!'),
    alternarPasso: async (passoId) => {
      const t = d.tarefas.find((x) => x.passos?.some((p) => p.id === passoId))
      const p = t?.passos?.find((x) => x.id === passoId)
      if (!t || !p) return
      // Marcar o último que falta conclui a tarefa inteira.
      const conclui = !t.concluida_em && !p.feito_em && t.passos!.every((x) => x.id === passoId || x.feito_em)
      if (conclui) soltarConfete(t.prazo === 'longo')
      // Otimista: o check muda na hora enquanto grava.
      setD((x) => ({ ...x, tarefas: x.tarefas.map((tt) => tt.id !== t.id ? tt : {
        ...tt, passos: tt.passos!.map((pp) => pp.id === passoId ? { ...pp, feito_em: pp.feito_em ? null : new Date().toISOString() } : pp),
      }) }))
      try {
        falhou((await supabase.rpc('alternar_passo', { p_passo: passoId })).error)
        if (conclui) limparNotifTarefa(t.id)
        await recarregar()
        if (conclui) depoisDeConcluir(t)
      } catch (e) { avisar('⚠ ' + (e as Error).message); await recarregar() }
    },
    apagarTarefa: (id) =>
      acao(async () => { falhou((await supabase.from('tarefas').delete().eq('id', id)).error); cancelarCronometro(id) }, 'Tarefa removida.'),
    alternarTarefa: async (id) => {
      const t = d.tarefas.find((x) => x.id === id)
      if (t && !t.concluida_em) soltarConfete(t.prazo === 'longo')
      try {
        const r = await supabase.rpc('alternar_tarefa', { p_tarefa: id })
        falhou(r.error)
        if (r.data) limparNotifTarefa(id)
        await recarregar()
        if (r.data) {
          if (t) depoisDeConcluir(t)
          else concluiu('tarefa', null, '✔ Tarefa concluída!')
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
    fecharResultado: () => {
      // Sugestão vista e não corrigida: não pergunta de novo.
      const h = d.heroi, it = pedidoHumor?.item
      setPedidoHumor(null)
      if (h && it && h.config.gasto_sugerido?.includes(chaveItem(it)))
        supabase.from('heroi').update({ config: semSugestao(h.config, chaveItem(it)) }).eq('user_id', userId).then(({ error }) => { if (!error) recarregar() })
    },
    ajustarItem: async (item, resp) => {
      const h = d.heroi
      if (!h) return null
      try {
        const novo = ajustarGasto(item.gasto, item.alvo, resp, resp)
        await gravarAjuste(item, novo, h.config)
        return textoMudanca(item, novo)
      } catch (e) { avisar('⚠ ' + (e as Error).message); return null }
    },
    responderResultado: async (corpo, cabeca, sent, valor) => {
      const p = pedidoHumor
      const item = p?.item
      const h = d.heroi
      if (!p || !item || !h) { setPedidoHumor(null); return null }
      const hoje = isoDia()
      try {
        if (sent) falhou((await supabase.from('humores').insert({ dia: hoje, sentimento: sent, origem: p.origem, referencia: p.referencia })).error)
        const k = chaveItem(item)
        if (!corpo && !cabeca && valor == null) {
          setPedidoHumor(null)
          if (h.config.gasto_sugerido?.includes(k)) await gravarAjuste(item, item.gasto, semSugestao(h.config, k))
          if (sent) avisar('Humor anotado. Obrigado por contar!')
          return null
        }
        const novo = valor ?? ajustarGasto(item.gasto, item.alvo, corpo, cabeca)
        await gravarAjuste(item, novo, { ...semSugestao(h.config, k), aprendizado: contar(h.config.aprendizado, k, hoje) })
        return textoMudanca(item, novo)
      } catch (e) { avisar('⚠ ' + (e as Error).message); setPedidoHumor(null); return null }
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
    salvarConfig: (c, silencioso = false) =>
      acao(async () => falhou((await supabase.from('heroi').update({ config: c }).eq('user_id', userId)).error), silencioso ? undefined : 'Configuração salva!'),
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
    criarLinkAgenda: (esconder, opcoes) =>
      acao(async () => {
        // v17: opções + o print do dia já saem juntos. Sem a migração, cai no jeito antigo (só eventos).
        const foto = montarFotoDia(d, opcoes, esconder, userId)
        const comV17 = { esconder_titulos: esconder, opcoes, foto, foto_em: foto.gerada_em }
        const salvar = (campos: object) => d.agendaLink
          ? supabase.from('agenda_links').update(campos).eq('token', d.agendaLink.token)
          : supabase.from('agenda_links').insert(campos)
        const r = await salvar(comV17)
        if (r.error && /opcoes|foto/.test(r.error.message)) falhou((await salvar({ esconder_titulos: esconder })).error)
        else falhou(r.error)
        if (!r.error) fotoEnviada.current = foto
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
    salvarTipoConta: async (nome) => {
      const n = nome.trim()
      const meus = d.contaTipos.filter((t) => t.user_id === userId)
      const ja = meus.find((t) => t.nome.toLowerCase() === n.toLowerCase())
      if (ja) return ja.id
      const r = await supabase.from('conta_tipos').insert({ nome: n, ordem: meus.length }).select('id').single()
      if (r.error) { avisar('⚠ ' + r.error.message); throw new Error(r.error.message) }
      await recarregar()
      return (r.data as { id: string }).id
    },
    renomearTipoConta: (id, nome) =>
      acao(async () => {
        const n = nome.trim()
        if (d.contaTipos.some((t) => t.user_id === userId && t.id !== id && t.nome.toLowerCase() === n.toLowerCase())) throw new Error(`Já existe o tipo "${n}".`)
        falhou((await supabase.from('conta_tipos').update({ nome: n }).eq('id', id)).error)
      }, 'Tipo renomeado!'),
    apagarTipoConta: (id) =>
      acao(async () => falhou((await supabase.from('conta_tipos').delete().eq('id', id)).error), 'Tipo apagado. As contas dele ficaram sem tipo.'),
    salvarConta: (c) =>
      acao(async () => {
        const campos = {
          nome: c.nome.trim(), dia_vencimento: c.dia_vencimento, tipo_id: c.tipo_id ?? null,
          valor_padrao: c.valor_padrao ?? null, ativa: c.ativa ?? true, notas: c.notas?.trim() || null,
          ...(c.mes_inicio ? { mes_inicio: c.mes_inicio } : {}), mes_fim: c.mes_fim ?? null,
          // compartilhar: só o dono decide (o banco recusa se o parceiro tentar)
          ...(c.compartilhada !== undefined && (!c.id || d.contas.find((x) => x.id === c.id)?.user_id === userId) ? { compartilhada: c.compartilhada } : {}),
          // v27: quem paga (null = quem cadastrou). Sem a migração, não manda o campo.
          ...(d.contaResponsavel && c.responsavel !== undefined ? { responsavel: c.responsavel } : {}),
        }
        if (!c.id) { falhou((await supabase.from('contas').insert(campos)).error); return }
        falhou((await supabase.from('contas').update(campos).eq('id', c.id)).error)
        // Mudou o cadastro: ajusta só os meses ainda não pagos.
        const atual = competenciaDe(isoDia())
        const abertos = d.contaMeses.filter((m) => m.conta_id === c.id && !m.pago_em)
        const fora = abertos.filter((m) => (campos.mes_fim && m.competencia > campos.mes_fim) || (c.mes_inicio && m.competencia < c.mes_inicio))
        if (fora.length) falhou((await supabase.from('conta_meses').delete().in('id', fora.map((m) => m.id))).error)
        for (const m of abertos) {
          if (fora.includes(m) || m.competencia < atual || m.vencimento_manual) continue
          const v = vencimentoOriginal(m.competencia, campos.dia_vencimento)
          if (v !== m.vencimento_original) falhou((await supabase.from('conta_meses').update({ vencimento_original: v }).eq('id', m.id)).error)
        }
      }, c.id ? 'Conta atualizada!' : '💰 Conta cadastrada!'),
    apagarConta: (id) =>
      acao(async () => falhou((await supabase.from('contas').delete().eq('id', id)).error), 'Conta apagada (com o histórico).'),
    alternarPagamento: async (mesId) => {
      const m = d.contaMeses.find((x) => x.id === mesId)
      if (!m) return
      const pagar = !m.pago_em
      // Quem paga de costume (v27) fica como quem pagou; sem ele, quem tocou.
      const conta = d.contas.find((c) => c.id === m.conta_id)
      const quem = (conta?.compartilhada && conta.responsavel) || userId
      // Otimista: o toque responde na hora.
      setD((x) => ({ ...x, contaMeses: x.contaMeses.map((y) => (y.id === mesId ? { ...y, pago_em: pagar ? isoDia() : null, pago_por: pagar ? quem : null } : y)) }))
      if (pagar) soltarConfete()
      try {
        falhou((await supabase.from('conta_meses').update(pagar ? { pago_em: isoDia(), pago_por: quem } : { pago_em: null }).eq('id', mesId)).error)
        avisar(pagar ? (m.valor == null ? '✔ Paga! Toque na conta para anotar o valor.' : '✔ Conta paga!') : 'Marcada como não paga.')
      } catch (e) {
        setD((x) => ({ ...x, contaMeses: x.contaMeses.map((y) => (y.id === mesId ? m : y)) }))
        avisar('⚠ ' + (e as Error).message)
      }
    },
    salvarMesConta: (mesId, campos, partes) =>
      acao(async () => {
        const antes = d.contaPartes.filter((p) => p.conta_mes_id === mesId)
        // Com divisão, quem manda no "pago" do mês são as partes (o banco sincroniza).
        const doMes = partes && partes.length ? { valor: campos.valor, vencimento_manual: campos.vencimento_manual } : campos
        falhou((await supabase.from('conta_meses').update(doMes).eq('id', mesId)).error)
        if (!partes) return
        const fora = antes.filter((p) => !partes.some((n) => n.pessoa === p.pessoa)).map((p) => p.id)
        if (fora.length) falhou((await supabase.from('conta_partes').delete().in('id', fora)).error)
        if (partes.length) {
          falhou((await supabase.from('conta_partes').upsert(
            partes.map((p) => ({ conta_mes_id: mesId, pessoa: p.pessoa, valor: p.valor, pago_em: p.pago_em })),
            { onConflict: 'conta_mes_id,pessoa' },
          )).error)
        } else if (antes.length) {
          // Tirou a divisão: o mês volta ao controle direto, como veio do formulário.
          falhou((await supabase.from('conta_meses').update(campos).eq('id', mesId)).error)
        }
      }, 'Salvo!'),
    salvarIdeia: (titulo) =>
      acao(async () => falhou((await supabase.from('recompensa_ideias').insert({ titulo: titulo.trim() })).error), '💡 Ideia guardada!'),
    apagarIdeia: (id) =>
      acao(async () => falhou((await supabase.from('recompensa_ideias').delete().eq('id', id)).error)),
  }), [d, userId, aviso, avisar, recarregar, acao, pontos, alternarDose, pularDose, doseAberta, pedidoHumor, pedirHumor, concluiu, gravarAjuste, feitoAtrasado, oferecerFeitoAntes])
  itensRef.current = store

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
