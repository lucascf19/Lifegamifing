// Ponte entre os dados do app (store) e o motor puro (motor.ts).
// Monta as ocorrências e os ganhos prontos a partir das tabelas; o motor faz o resto.
import type { Agua, Compromisso, Conclusao, Config, Dose, Missao, MissaoRegra, Registro, Tarefa } from './types'
import { cfg, horarioNoDia, ligada, rotinaDoDia } from './game'
import { danosRefeicao, NOMES_REFEICAO, REFEICOES_DESDE } from './refeicoes'
import { recuperaDe } from './classes'
import { ocorreEm } from './repete'
import { deIsoDia, isoDia, somaDias } from './dates'
import {
  alertas, avaliar, dividir, estadoDe, limiteDe, escudosAgora, simularDia, REGRA_PADRAO,
  type Alvo, type GanhoPronto, type NivelAjuda, type Ocorrencia, type PassoOcorrencia, type Peso, type Regra,
} from './motor'
import { inicioDoDia, type Noite, type Qualidade } from './sono'
import { ganhosSaude, type SaudeDia } from './saude'

export interface DadosMotor {
  missoes: Missao[]
  conclusoes: Conclusao[]
  tarefas: Tarefa[]
  compromissos: Compromisso[]
  doses: Dose[]
  agua: Agua[]
  registros: Registro[]
  escudos: string[]
  config: Config | undefined
  /** Meta diária de água (ml). Bater a meta recupera HP uma vez no dia. */
  metaAguaMl?: number
  /** v6 etapa 6: resumos do Health Connect (passos e treinos entram como ganhos). */
  saude?: SaudeDia[]
}

/** v6: recompensa de bater a meta de água no dia. */
export const HP_META_AGUA = 10

export const motorLigado = (c: Config | undefined) => !!c?.motor_v5_desde
export const nivelAjuda = (c: Config | undefined): NivelAjuda => c?.ajuda ?? 'moderado'

/** Regra que valia num dia: a mais recente com vale_desde <= dia; sem histórico, a atual da missão. */
export function regraNoDia(m: Missao, dia: string, cfgRpg?: Config): Regra {
  const hist = (m.regras ?? []).filter((r) => r.vale_desde <= dia).sort((a, b) => b.vale_desde.localeCompare(a.vale_desde))[0] as MissaoRegra | undefined
  const base = hist ?? m
  return {
    alvo: base.energia ?? REGRA_PADRAO.alvo,
    peso: base.peso ?? REGRA_PADRAO.peso,
    horario: horarioNoDia({ ...m, horario: base.horario }, dia),
    tolerancia_min: base.tolerancia_min ?? REGRA_PADRAO.tolerancia_min,
    // O gasto (e o tipo) não têm histórico por dia: vale o atual da missão.
    gasto: m.gasto ?? 0,
    recupera: recuperaDe(m.recupera, m.categoria, cfgRpg),
  }
}

const quando = (feito: string | null | undefined, marcado: string) => new Date(feito ?? marcado)

/** Momento em que a tarefa passa a contar como atrasada (null = sem data, nunca atrasa). */
export function limiteTarefa(t: Tarefa): Date | null {
  if (!t.data_limite) return null
  return limiteDe(t.data_limite, { alvo: t.energia, peso: t.peso ?? 2, horario: t.hora, tolerancia_min: t.tolerancia_min ?? 60 })
}
/** Momento em que a rotina daquele dia passa a contar como atrasada. */
export const limiteMissao = (m: Missao, dia: string): Date => limiteDe(dia, regraNoDia(m, dia))
/** Sugestão para "fiz antes": o horário marcado (ou meio-dia do dia), nunca no futuro. */
export function sugestaoFeito(dia: string, horario: string | null | undefined): Date {
  const [y, mo, d] = dia.split('-').map(Number)
  const [h, mi] = (horario ?? '12:00').split(':').map(Number)
  const x = new Date(y, mo - 1, d, h, mi || 0)
  return x > new Date() ? new Date() : x
}

/** Passos para o motor. Os marcados junto com a conclusão (ou depois dela, por um "fiz antes")
 *  contam como feitos no mesmo momento da tarefa. */
export function passosDaOcorrencia(t: Tarefa, feitaEm: Date | null): PassoOcorrencia[] | undefined {
  if (!t.passos?.length) return undefined
  return t.passos.map((p) => {
    let f = p.feito_em ? new Date(p.feito_em) : null
    if (f && feitaEm && f > feitaEm) f = feitaEm
    return { id: p.id, titulo: p.titulo, peso: (p.peso ?? 2) as Peso, feitaEm: f }
  })
}

/** Todas as ocorrências (rotinas por dia + tarefas com data) entre `de` e `ate`. */
export function ocorrencias(d: DadosMotor, de: string, ate: string): Ocorrencia[] {
  const out: Ocorrencia[] = []
  for (let dia = de; dia <= ate; dia = isoDia(somaDias(deIsoDia(dia), 1))) {
    for (const m of d.missoes) {
      const pulada = (m.excecoes ?? []).some((e) => e.dia === dia && e.novo_dia === null)
      if (!rotinaDoDia(m, dia) && !pulada) continue
      const c = d.conclusoes.find((x) => x.missao_id === m.id && x.dia === dia)
      out.push({ id: `missao:${m.id}:${dia}`, titulo: m.titulo, dia, regra: regraNoDia(m, dia, d.config), pulada,
        feitaEm: c ? quando(c.feito_em, c.created_at) : null })
    }
  }
  for (const t of d.tarefas) {
    const feitaEm = t.concluida_em ? quando(t.feito_em, t.concluida_em) : null
    // Com data: avaliada no dia da data. Sem data: só entra quando é concluída (nunca falha).
    const dia = t.data_limite ?? (feitaEm ? isoDia(feitaEm) : null)
    if (!dia || dia < de || dia > ate) continue
    out.push({
      id: `tarefa:${t.id}`, titulo: t.titulo, dia, pulada: false, feitaEm, ligaBuff: t.prazo === 'longo',
      passos: passosDaOcorrencia(t, feitaEm),
      regra: t.data_limite
        ? { alvo: t.energia, peso: t.peso ?? 2, horario: t.hora, tolerancia_min: t.tolerancia_min ?? 60, gasto: t.gasto ?? 0, recupera: recuperaDe(t.recupera, t.categoria, d.config) }
        : { alvo: t.energia, peso: t.peso ?? 2, horario: null, tolerancia_min: 1440, gasto: t.gasto ?? 0, recupera: recuperaDe(t.recupera, t.categoria, d.config) },
    })
  }
  return out
}

const NOME_REGISTRO: Record<string, string> = { refeicao: '🍽 Refeição', higiene: '🪥 Higiene', sono: '🌙 Sono' }

/**
 * Pontos que já vêm gravados (água, doses, rotinas fixas, compromissos), com a regra v6 da energia:
 * água só dá XP, e bater a meta do dia recupera HP_META_AGUA uma vez; refeição e higiene RECUPERAM;
 * remédio e sono só dão XP (o sono vira o começo do dia); evento GASTA o que a pessoa disse nele.
 */
/** v6 etapa 2: dano das refeições não registradas (e devolução ao comer atrasado), de `de` até hoje. */
export function danosRefeicoes(d: DadosMotor, de: string, agora: Date): GanhoPronto[] {
  if (!ligada(d.config, 'refeicao')) return []
  const horas = cfg(d.config).refeicoes as Record<string, string>
  const escudos = new Set(d.escudos)
  const hoje = isoDia(agora)
  const out: GanhoPronto[] = []
  for (let dia = de < REFEICOES_DESDE ? REFEICOES_DESDE : de; dia <= hoje; dia = isoDia(somaDias(deIsoDia(dia), 1))) {
    for (const item of ['cafe', 'almoco', 'jantar']) {
      const r = d.registros.find((x) => x.dia === dia && x.tipo === 'refeicao' && x.item === item)
      out.push(...danosRefeicao({
        dia, item, horario: horas[item] ?? '12:00', agora, escudo: escudos.has(dia),
        comidaEm: r && !r.pulada ? new Date(r.inicio ?? r.created_at) : null, xpBase: r && !r.pulada ? r.xp : undefined,
        puladaEm: r?.pulada ? new Date(r.created_at) : null,
      }))
    }
  }
  return out
}

export function ganhosProntos(d: DadosMotor, de: string, agora = new Date()): GanhoPronto[] {
  const agua = d.agua.filter((a) => a.dia >= de).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const metaBatida: GanhoPronto[] = []
  if (d.metaAguaMl && d.metaAguaMl > 0) {
    const soma = new Map<string, number>()
    for (const a of agua) {
      const antes = soma.get(a.dia) ?? 0
      soma.set(a.dia, antes + a.ml)
      if (antes < d.metaAguaMl && antes + a.ml >= d.metaAguaMl)
        metaBatida.push({ id: `agua-meta:${a.dia}`, titulo: '💧 Meta de água batida!', quando: new Date(a.created_at), dia: a.dia, xp: 0, hp: HP_META_AGUA, mp: 0 })
    }
  }
  return [
    ...agua.map((a) => ({ id: `agua:${a.id}`, titulo: '💧 Água', quando: new Date(a.created_at), dia: a.dia, xp: a.xp, hp: 0, mp: 0 })),
    ...metaBatida,
    ...d.doses.filter((x) => x.dia >= de && !x.pulada).map((x) => ({ id: `dose:${x.id}`, titulo: '💊 Remédio', quando: new Date(x.tomado_em), dia: x.dia, xp: x.xp, hp: 0, mp: 0 })),
    ...danosRefeicoes(d, de, agora),
    ...ganhosSaude(d.saude ?? [], de, d.config, agora),
    // Etapa 4: a recarga de cada refeição/higiene pode ter sido ajustada pelas respostas (config.recarga).
    ...d.registros.filter((r) => r.dia >= de && !r.pulada).map((r) => ({ id: `reg:${r.id}`, titulo: r.tipo === 'refeicao' && r.item ? `🍽 ${NOMES_REFEICAO[r.item] ?? 'Refeição'}` : NOME_REGISTRO[r.tipo] ?? r.tipo, quando: new Date(r.tipo === 'refeicao' && r.inicio ? r.inicio : r.created_at), dia: r.dia, xp: r.xp,
      hp: r.tipo === 'sono' ? 0 : (r.item ? d.config?.recarga?.[r.item] : undefined) ?? r.hp, mp: r.tipo === 'sono' ? 0 : r.mp })),
    ...d.conclusoes.filter((c) => c.compromisso_id && c.dia >= de).map((c) => {
      const ev = d.compromissos.find((x) => x.id === c.compromisso_id)
      const { hp, mp } = dividir(ev?.energia ?? 'mp', Math.max(0, ev?.gasto ?? 0))
      const sinal = ev?.recupera ? 1 : -1
      return { id: `comp:${c.id}`, titulo: `📅 ${ev?.titulo ?? 'Compromisso'}`, quando: new Date(c.created_at), dia: c.dia, xp: c.xp, hp: sinal * hp || 0, mp: sinal * mp || 0 }
    }),
  ]
}

export interface Previsao {
  /** O que ainda falta hoje gasta (líquido: o que recupera desconta). */
  hp: number
  mp: number
  /** Quantos itens entram na conta. */
  itens: number
}

/**
 * v6 etapa 3 (alerta de excesso): soma o gasto do que ainda falta fazer hoje — hábitos e tarefas de hoje
 * não feitos (e atrasados ainda pendentes) e eventos seus de hoje sem conclusão. Autocuidado/Descanso descontam.
 * `extra` = um item que está sendo criado/editado agora (ex.: a tarefa do formulário).
 */
export function previsaoHoje(d: DadosMotor, pendentes: readonly { ocorrencia: Ocorrencia }[], agora = new Date(),
  extra?: { alvo: Alvo; gasto: number; recupera?: boolean; ignorar?: string }): Previsao {
  const hoje = isoDia(agora)
  let hp = 0, mp = 0, itens = 0
  const somar = (alvo: Alvo, gasto: number, recupera?: boolean) => {
    if (!gasto) return
    const x = dividir(alvo, Math.max(0, gasto))
    const s = recupera ? -1 : 1
    hp += s * x.hp; mp += s * x.mp; itens++
  }
  for (const a of pendentes) {
    if (a.ocorrencia.dia > hoje || (extra?.ignorar && a.ocorrencia.id === extra.ignorar)) continue
    somar(a.ocorrencia.regra.alvo, a.ocorrencia.regra.gasto ?? 0, a.ocorrencia.regra.recupera)
  }
  const feitos = new Set(d.conclusoes.filter((c) => c.compromisso_id && c.dia === hoje).map((c) => c.compromisso_id))
  for (const c of d.compromissos) {
    if (!c.gasto || feitos.has(c.id)) continue
    const ini = new Date(c.inicio)
    if (!ocorreEm(c.repete, c.repete_dias ?? [], isoDia(ini), hoje)) continue
    const fim = new Date(agora); fim.setHours(ini.getHours(), ini.getMinutes() + c.duracao_min, 0, 0)
    if (fim <= agora) continue  // já passou: não é mais previsão
    somar(c.energia ?? 'mp', c.gasto, !!c.recupera)
  }
  if (extra) somar(extra.alvo, extra.gasto, extra.recupera)
  return { hp: Math.max(0, hp), mp: Math.max(0, mp), itens }
}

/** Texto do alerta de excesso, ou null se a energia dá conta. */
export function textoExcesso(p: Previsao, atual: { hp: number; mp: number }): string | null {
  const falta: string[] = []
  if (p.hp > atual.hp) falta.push(`${p.hp} de HP e você tem ${atual.hp}`)
  if (p.mp > atual.mp) falta.push(`${p.mp} de MP e você tem ${atual.mp}`)
  if (!falta.length) return null
  return `⚖ O que falta hoje gasta uns ${falta.join('; e ')}. Quer mover alguma coisa?`
}

/** Noites registradas (rotina Sono), para o check-in e a dívida de sono. */
export function noites(d: Pick<DadosMotor, 'registros'>): Noite[] {
  return d.registros.filter((r) => r.tipo === 'sono').map((r) => ({
    dia: r.dia, qualidade: (r.qualidade ?? null) as Qualidade | null, minutos: r.minutos,
    corpo_cansado: !!r.corpo_cansado, cabeca_cansada: !!r.cabeca_cansada,
  }))
}

/** Estado de hoje + avaliações + escudos + alertas. Só faz sentido com o motor ligado. */
export function motorHoje(d: DadosMotor, agora = new Date(), maxAlertas = 2, inicioSemana?: string) {
  const hoje = isoDia(agora)
  const desde = d.config?.motor_v5_desde ?? hoje
  // O app carrega 120 dias; antes disso (ou antes de ligar o v5) valem os pontos já gravados.
  const limite120 = isoDia(somaDias(agora, -120))
  const de = desde > hoje ? hoje : desde < limite120 ? limite120 : desde
  const escudos = new Set(d.escudos)
  const ocs = ocorrencias(d, de, hoje)
  const ns = noites(d)
  const meta = cfg(d.config).meta_sono_h
  const inicio = inicioDoDia(ns, hoje, meta)
  const { avaliacoes, estado, lancamentos } = estadoDe(hoje, { ocorrencias: ocs, ganhosProntos: ganhosProntos(d, de, agora), escudos, agora, inicio })

  // XP: o total do banco (xp_total) traz o XP gravado pelo cálculo antigo nas missões/tarefas.
  // Troca, a partir de `de`, o gravado pelo calculado (com peso, bônus e exaustão).
  let xpMotor = 0, xpSemana = 0
  const xpPorDia: Record<string, number> = {}
  for (let x = de; x <= hoje; x = isoDia(somaDias(deIsoDia(x), 1))) {
    const e = x === hoje ? estado : simularDia(x, lancamentos, escudos.has(x), undefined, inicioDoDia(ns, x, meta))
    // Refeições e Health Connect: não são gravados no banco, então entram aqui (não estão no xp_total).
    xpMotor += e.lancamentos.filter((l) => /^(missao|tarefa|refeicao|saude):/.test(l.ref)).reduce((s, l) => s + l.xp, 0)
    xpPorDia[x] = e.xpRecompensa
    if (inicioSemana && x >= inicioSemana) xpSemana += e.xpRecompensa
  }
  const ids = new Set(ocs.map((o) => o.id))
  const xpGravado =
    d.conclusoes.filter((c) => c.missao_id && ids.has(`missao:${c.missao_id}:${c.dia}`)).reduce((s, c) => s + c.xp, 0) +
    d.tarefas.filter((t) => ids.has(`tarefa:${t.id}`)).reduce((s, t) => s + t.xp, 0)
  // Cargas do escudo: 1 por semana (segunda), guarda até 2. Mesma conta do modo clássico.
  const saldoParaUsar = escudosAgora(escudos, hoje).saldo
  return {
    estado, avaliacoes,
    /** v6: começo do dia (sono, dívida, check-in feito ou não). */
    inicio,
    /** Somar ao xp_total do banco para ter o XP do motor v5. */
    xpAjuste: xpMotor - xpGravado,
    /** XP da semana para a Recompensa (dias de escudo também contam). Só se `inicioSemana` vier. */
    xpSemana,
    /** XP de recompensa por dia, de `desdeMotor` até hoje (antes disso, valem os pontos gravados). */
    xpPorDia, desdeMotor: de,
    escudo: { ativo: escudos.has(hoje), saldo: saldoParaUsar },
    alertas: alertas(avaliacoes.filter((a) => a.ocorrencia.dia === hoje || a.status === 'pendente'), estado, saldoParaUsar, maxAlertas),
    pendentesHoje: avaliacoes.filter((a) => a.status === 'pendente'),
  }
}

export { avaliar }
