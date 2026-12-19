// Financeiro: contas fixas mensais. Funções puras (sem banco), testadas em financeiro.test.ts.
// Todas as datas são "YYYY-MM-DD" e a conta é feita em UTC só para não depender do fuso do aparelho.

// CÓPIA de src/lib/financeiro.ts para o conector (Deno não enxerga src/).
// Não edite aqui: mude src/lib/financeiro.ts e copie de novo; o teste
// src/lib/financeiroConector.test.ts avisa se as duas ficarem diferentes.
// --- tipos (os de src/lib/types.ts, só o que as regras usam) ---
export interface Conta { id: string; user_id: string; tipo_id: string | null; nome: string; dia_vencimento: number; valor_padrao: number | null; ativa: boolean; mes_inicio: string; mes_fim: string | null }
export interface ContaMes { id: string; user_id: string; conta_id: string; competencia: string; vencimento_original: string; vencimento_manual: string | null; valor: number | null; pago_em: string | null; pago_por: string | null }
export interface ContaParte { id: string; conta_mes_id: string; pessoa: string; valor: number | null; pago_em: string | null }
// --- fim dos tipos ---

const pad = (n: number) => String(n).padStart(2, '0')
const utc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)) }
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
export const somaDiasIso = (dia: string, n: number) => { const d = utc(dia); d.setUTCDate(d.getUTCDate() + n); return iso(d) }
export const diasEntre = (de: string, ate: string) => Math.round((utc(ate).getTime() - utc(de).getTime()) / 86_400_000)

/** Domingo de Páscoa (calendário gregoriano, algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): string {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return `${ano}-${pad(mes)}-${pad(dia)}`
}

/**
 * Dias sem expediente bancário no país inteiro (opção "b": calendário dos bancos).
 * Base: Resolução CMN 4.880/2020 — além de sábados e domingos, não são dias úteis os feriados
 * nacionais, a segunda e a terça de Carnaval e Corpus Christi (13 datas por ano, como a Febraban divulga).
 * Feriados municipais/estaduais não entram (variam por cidade).
 * Para mudar a lista, é só aqui: os meses já gerados se ajustam sozinhos.
 */
const cacheFeriados = new Map<number, Map<string, string>>()
export function feriadosBancarios(ano: number): Map<string, string> {
  const pronto = cacheFeriados.get(ano)
  if (pronto) return pronto
  const p = pascoa(ano)
  const f = new Map<string, string>([
    [`${ano}-01-01`, 'Confraternização Universal'],
    [somaDiasIso(p, -48), 'Carnaval (segunda)'],
    [somaDiasIso(p, -47), 'Carnaval (terça)'],
    [somaDiasIso(p, -2), 'Sexta-feira Santa'],
    [`${ano}-04-21`, 'Tiradentes'],
    [`${ano}-05-01`, 'Dia do Trabalho'],
    [somaDiasIso(p, 60), 'Corpus Christi'],
    [`${ano}-09-07`, 'Independência'],
    [`${ano}-10-12`, 'Nossa Senhora Aparecida'],
    [`${ano}-11-02`, 'Finados'],
    [`${ano}-11-15`, 'Proclamação da República'],
    [`${ano}-12-25`, 'Natal'],
  ])
  if (ano >= 2024) f.set(`${ano}-11-20`, 'Consciência Negra') // feriado nacional desde 2024 (Lei 14.759/2023)
  cacheFeriados.set(ano, f)
  return f
}

export function feriado(dia: string): string | null {
  return feriadosBancarios(Number(dia.slice(0, 4))).get(dia) ?? null
}

export function diaUtil(dia: string): boolean {
  const dow = utc(dia).getUTCDay()
  return dow !== 0 && dow !== 6 && !feriado(dia)
}

/** O próprio dia, se for útil; senão o próximo dia útil. */
export function proximoDiaUtil(dia: string): string {
  let d = dia
  for (let n = 0; n < 15 && !diaUtil(d); n++) d = somaDiasIso(d, 1)
  return d
}

/** Por que a data mudou (para mostrar ao lado da data original). */
export function motivoAjuste(dia: string): string | null {
  const f = feriado(dia)
  if (f) return f
  const dow = utc(dia).getUTCDay()
  return dow === 6 ? 'sábado' : dow === 0 ? 'domingo' : null
}

/** Competência = primeiro dia do mês ("2026-12-01"). */
export const competenciaDe = (dia: string) => dia.slice(0, 8) + '01'
export const proximaCompetencia = (comp: string, n = 1) => {
  const d = utc(comp); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)))
}

/** Dia cadastrado dentro do mês. 31 em mês de 30 vira 30; em fevereiro vira 28/29. */
export function vencimentoOriginal(competencia: string, diaVencimento: number): string {
  const d = utc(competencia)
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  return competencia.slice(0, 8) + pad(Math.min(diaVencimento, ultimo))
}

/** A data que vale: a corrigida à mão naquele mês, ou o próximo dia útil. */
export function vencimento(m: Pick<ContaMes, 'vencimento_original' | 'vencimento_manual'>): string {
  return m.vencimento_manual ?? proximoDiaUtil(m.vencimento_original)
}

export type Situacao = 'paga' | 'atrasada' | 'hoje' | 'proxima'
export function situacao(m: ContaMes, hoje: string): Situacao {
  if (m.pago_em) return 'paga'
  const v = vencimento(m)
  return v < hoje ? 'atrasada' : v === hoje ? 'hoje' : 'proxima'
}

/** Dias de atraso: no pagamento (se paga) ou até hoje (se não). 0 = em dia. */
export function diasAtraso(m: ContaMes, hoje: string): number {
  return Math.max(0, diasEntre(vencimento(m), m.pago_em ?? hoje))
}

/** Partes de um mês (v13). */
export const partesDo = (partes: ContaParte[], mesId: string) => partes.filter((p) => p.conta_mes_id === mesId)

/** Soma das partes com valor; null se nenhuma tem valor. */
function somaPartes(ps: ContaParte[]): number | null {
  const com = ps.filter((p) => p.valor != null)
  return com.length ? arred(com.reduce((t, p) => t + Number(p.valor), 0)) : null
}

/**
 * Valor do mês: o anotado; senão a soma das partes (Lucas 1000 + Irene 1500 = 2500);
 * senão o padrão da conta (estimado).
 */
export function valorDe(m: ContaMes, conta: Conta | undefined, partes: ContaParte[] = []): { valor: number | null; estimado: boolean } {
  if (m.valor != null) return { valor: Number(m.valor), estimado: false }
  const soma = somaPartes(partesDo(partes, m.id))
  if (soma != null) return { valor: soma, estimado: false }
  if (conta?.valor_padrao != null) return { valor: Number(conta.valor_padrao), estimado: true }
  return { valor: null, estimado: false }
}

/** Valor que de fato saiu do bolso num mês pago (sem estimativa). */
function valorPago(m: ContaMes, partes: ContaParte[]): number | null {
  if (m.valor != null) return Number(m.valor)
  return somaPartes(partesDo(partes, m.id))
}

export type NovoMes = Pick<ContaMes, 'user_id' | 'conta_id' | 'competencia' | 'vencimento_original'>

/**
 * Meses que ainda não existem no banco, do mês inicial de cada conta até o mês que vem.
 * Não depende de nada ter sido pago: um mês esquecido não trava os seguintes.
 * Conta inativa não gera meses novos (os que já existem ficam).
 */
export function mesesFaltando(contas: Conta[], meses: Pick<ContaMes, 'conta_id' | 'competencia'>[], hoje: string): NovoMes[] {
  const tem = new Set(meses.map((m) => m.conta_id + m.competencia))
  const ate = proximaCompetencia(competenciaDe(hoje))
  const novos: NovoMes[] = []
  for (const c of contas) {
    if (!c.ativa) continue
    const fim = c.mes_fim && c.mes_fim < ate ? c.mes_fim : ate
    for (let comp = c.mes_inicio, n = 0; comp <= fim && n < 600; comp = proximaCompetencia(comp), n++) {
      if (!tem.has(c.id + comp)) novos.push({ user_id: c.user_id, conta_id: c.id, competencia: comp, vencimento_original: vencimentoOriginal(comp, c.dia_vencimento) })
    }
  }
  return novos
}

/** Contas para o topo do Início: atrasadas (de qualquer mês) e as que vencem hoje. */
export function contasDoDia(meses: ContaMes[], hoje: string): ContaMes[] {
  return meses.filter((m) => !m.pago_em && vencimento(m) <= hoje)
    .sort((a, b) => vencimento(a).localeCompare(vencimento(b)))
}

/** Contas que vencem (data ajustada) num dia do calendário. */
export function contasNoDia(meses: ContaMes[], dia: string): ContaMes[] {
  return meses.filter((m) => vencimento(m) === dia)
}

export interface VisaoMes {
  atrasadas: ContaMes[]
  proximas: ContaMes[]
  pagas: ContaMes[]
  totalPago: number
  totalAberto: number
  /** algum valor do total em aberto é estimado (valor padrão) ou falta valor */
  abertoEstimado: boolean
  semValor: number
  /** pagas sem valor anotado (ficam fora do total pago) */
  pagasSemValor: number
  /** Partes já pagas de meses divididos que ainda estão em aberto (entram no total pago). */
  partesPagas: number
}

/**
 * Visão de um mês. Atrasadas de meses anteriores também aparecem (no mês atual),
 * porque continuam devendo; as pagas são só as daquele mês.
 */
export function visaoDoMes(meses: ContaMes[], contas: Conta[], competencia: string, hoje: string, partes: ContaParte[] = []): VisaoMes {
  const porId = new Map(contas.map((c) => [c.id, c]))
  const atual = competenciaDe(hoje)
  const doMes = meses.filter((m) => m.competencia === competencia)
  const anterioresAbertas = competencia === atual ? meses.filter((m) => m.competencia < competencia && !m.pago_em) : []
  const ordem = (a: ContaMes, b: ContaMes) => vencimento(a).localeCompare(vencimento(b))
  const abertas = [...anterioresAbertas, ...doMes.filter((m) => !m.pago_em)]
  const atrasadas = abertas.filter((m) => vencimento(m) < hoje).sort(ordem)
  const proximas = abertas.filter((m) => vencimento(m) >= hoje).sort(ordem)
  const pagas = doMes.filter((m) => m.pago_em).sort(ordem)
  let totalPago = 0, totalAberto = 0, abertoEstimado = false, semValor = 0, pagasSemValor = 0, partesPagas = 0
  // Pago soma só o valor anotado (o padrão é estimativa e não vale para o que já saiu do bolso).
  for (const m of pagas) { const v = valorPago(m, partes); if (v == null) pagasSemValor++; else totalPago += v }
  for (const m of abertas) {
    const v = valorDe(m, porId.get(m.conta_id), partes)
    if (v.valor == null) { semValor++; abertoEstimado = true; continue }
    if (v.estimado) abertoEstimado = true
    // Mês dividido com parte já paga: o que já saiu do bolso conta como pago, o resto segue em aberto.
    let jaPago = 0
    for (const p of partesDo(partes, m.id)) {
      if (!p.pago_em || p.valor == null) continue
      jaPago += Number(p.valor)
      if (m.competencia === competencia) { totalPago += Number(p.valor); partesPagas++ }
    }
    totalAberto += Math.max(0, v.valor - jaPago)
  }
  return { atrasadas, proximas, pagas, totalPago: arred(totalPago), totalAberto: arred(totalAberto), abertoEstimado, semValor, pagasSemValor, partesPagas }
}

export interface Pagamento {
  mes: ContaMes
  pessoa: string | null
  valor: number | null
  pago_em: string
}

/** Uma conta paga no mês, numa linha só: dividida mostra "Lucas + Irene" e quanto cada um pagou. */
export interface ContaPaga {
  mes: ContaMes
  /** quem pagou, na ordem dos pagamentos (sem repetir) */
  pessoas: (string | null)[]
  /** só quando o mês é dividido: a parte paga de cada pessoa */
  partes: { pessoa: string | null; valor: number | null }[]
  /** soma do que foi pago; null se nada tem valor */
  valor: number | null
  /** data do último pagamento */
  pago_em: string
  /** dividida e ainda falta alguma parte */
  parcial: boolean
}

export interface ResumoMes {
  /** cada pagamento do mês: um por mês pago inteiro, ou um por parte paga */
  pagamentos: Pagamento[]
  /** os mesmos pagamentos agrupados por conta (uma linha por conta) */
  contasPagas: ContaPaga[]
  total: number
  /** quanto cada pessoa pagou no mês, e quanto disso por tipo de conta */
  porPessoa: { pessoa: string | null; total: number; qtd: number; porTipo: { tipo: string | null; total: number }[] }[]
  pagasComAtraso: number
  semValor: number
}

/**
 * Resumo do mês (competência): quem pagou quanto. Sem dívida nem saldo entre as pessoas.
 * Mês dividido conta cada parte paga (mesmo que a outra parte ainda falte);
 * mês sem partes conta o valor inteiro para quem pagou.
 */
export function resumoDoMes(meses: ContaMes[], competencia: string, contas: Conta[] = [], partes: ContaParte[] = []): ResumoMes {
  const tipoDe = new Map(contas.map((c) => [c.id, c.tipo_id]))
  const pagamentos: Pagamento[] = []
  let pagasComAtraso = 0
  for (const m of meses.filter((x) => x.competencia === competencia)) {
    const ps = partesDo(partes, m.id)
    if (ps.length) {
      for (const p of ps) if (p.pago_em) pagamentos.push({ mes: m, pessoa: p.pessoa, valor: p.valor == null ? null : Number(p.valor), pago_em: p.pago_em })
    } else if (m.pago_em) {
      pagamentos.push({ mes: m, pessoa: m.pago_por, valor: m.valor == null ? null : Number(m.valor), pago_em: m.pago_em })
    }
    if (m.pago_em && m.pago_em > vencimento(m)) pagasComAtraso++
  }
  pagamentos.sort((a, b) => a.pago_em.localeCompare(b.pago_em))
  const pessoas = new Map<string | null, { total: number; qtd: number; tipos: Map<string | null, number> }>()
  let total = 0, semValor = 0
  for (const p of pagamentos) {
    if (p.valor == null) semValor++
    total += p.valor ?? 0
    const x = pessoas.get(p.pessoa) ?? { total: 0, qtd: 0, tipos: new Map() }
    x.total += p.valor ?? 0; x.qtd++
    const t = tipoDe.get(p.mes.conta_id) ?? null
    x.tipos.set(t, (x.tipos.get(t) ?? 0) + (p.valor ?? 0))
    pessoas.set(p.pessoa, x)
  }
  const porMes = new Map<string, ContaPaga>()
  for (const p of pagamentos) {
    const ps = partesDo(partes, p.mes.id)
    const x = porMes.get(p.mes.id) ?? { mes: p.mes, pessoas: [], partes: [], valor: null, pago_em: p.pago_em, parcial: ps.some((y) => !y.pago_em) }
    if (!x.pessoas.includes(p.pessoa)) x.pessoas.push(p.pessoa)
    if (ps.length) x.partes.push({ pessoa: p.pessoa, valor: p.valor })
    if (p.valor != null) x.valor = arred((x.valor ?? 0) + p.valor)
    if (p.pago_em > x.pago_em) x.pago_em = p.pago_em
    porMes.set(p.mes.id, x)
  }
  const contasPagas = [...porMes.values()].sort((a, b) => a.pago_em.localeCompare(b.pago_em))
  return {
    pagamentos, contasPagas, total: arred(total), pagasComAtraso, semValor,
    porPessoa: [...pessoas].map(([pessoa, x]) => ({
      pessoa, total: arred(x.total), qtd: x.qtd,
      porTipo: [...x.tipos].map(([tipo, v]) => ({ tipo, total: arred(v) })).sort((a, b) => b.total - a.total),
    })).sort((a, b) => b.total - a.total),
  }
}

const arred = (n: number) => Math.round(n * 100) / 100

export const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const dataCurta = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const nomeMes = (comp: string) => `${MESES[Number(comp.slice(5, 7)) - 1]} ${comp.slice(0, 4)}`
export const nomeMesCurto = (comp: string) => `${MESES[Number(comp.slice(5, 7)) - 1].slice(0, 3)}/${comp.slice(2, 4)}`

/**
 * Conta dividida entre 2 pessoas: o que sobra para a outra quando uma já tem valor.
 * Total sem valor → null (não dá para saber o restante). Nunca negativo.
 */
export function restanteDaDivisao(total: number | null | undefined, parte: number | null | undefined): number | null {
  if (total == null || parte == null) return null
  return arred(Math.max(0, total - parte))
}

/** "R$ 1.234,56" / "1234,56" / "1234.56" → número. Vazio → null. */
export function lerValor(t: string): number | null {
  const s = t.replace(/[^\d,.-]/g, '').trim()
  if (!s) return null
  const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s)
  return Number.isFinite(n) && n >= 0 ? arred(n) : null
}
