import { describe, expect, it } from 'vitest'
import {
  contasDoDia, diasAtraso, diaUtil, feriado, lerValor, mesesFaltando, motivoAjuste, pascoa, proximoDiaUtil,
  resumoDoMes, situacao, valorDe, vencimento, vencimentoOriginal, visaoDoMes,
  restanteDaDivisao,
} from './financeiro'
import type { Conta, ContaMes, ContaParte } from './types'

const C = (id: string, dia: number, extra: Partial<Conta> = {}): Conta => ({
  id, user_id: 'eu', tipo_id: null, nome: id, dia_vencimento: dia, valor_padrao: null, ativa: true,
  mes_inicio: '2026-12-01', mes_fim: null, notas: null, compartilhada: false, created_at: '', ...extra,
})
const M = (conta: string, comp: string, venc: string, extra: Partial<ContaMes> = {}): ContaMes => ({
  id: conta + comp, user_id: 'eu', conta_id: conta, competencia: comp, vencimento_original: venc,
  vencimento_manual: null, valor: null, pago_em: null, pago_por: null, ...extra,
})

describe('feriados bancários', () => {
  it('Páscoa', () => {
    expect(pascoa(2026)).toBe('2026-04-05')
    expect(pascoa(2027)).toBe('2027-03-28')
    expect(pascoa(2028)).toBe('2028-04-16')
  })
  it('móveis de 2027: Carnaval, Sexta Santa, Corpus Christi', () => {
    expect(feriado('2027-02-08')).toBe('Carnaval (segunda)')
    expect(feriado('2027-02-09')).toBe('Carnaval (terça)')
    expect(feriado('2027-02-10')).toBeNull() // quarta de cinzas: banco abre (meio-dia)
    expect(feriado('2027-03-26')).toBe('Sexta-feira Santa')
    expect(feriado('2027-05-27')).toBe('Corpus Christi')
  })
  it('Carnaval de 2026 bate com o calendário divulgado (16 e 17/02)', () => {
    expect(feriado('2026-02-16')).not.toBeNull()
    expect(feriado('2026-02-17')).not.toBeNull()
  })
  it('13 datas por ano', () => {
    const n = (ano: number) => { let k = 0; for (let d = new Date(Date.UTC(ano, 0, 1)); d.getUTCFullYear() === ano; d.setUTCDate(d.getUTCDate() + 1)) if (feriado(d.toISOString().slice(0, 10))) k++; return k }
    expect(n(2027)).toBe(13)
    expect(n(2028)).toBe(13)
  })
  it('fim de semana não é dia útil', () => {
    expect(diaUtil('2026-12-26')).toBe(false) // sábado
    expect(diaUtil('2026-12-27')).toBe(false) // domingo
    expect(diaUtil('2026-12-28')).toBe(true)
  })
})

describe('vencimento', () => {
  it('dia 31 em mês de 30 vira 30', () => {
    expect(vencimentoOriginal('2027-04-01', 31)).toBe('2027-04-30')
  })
  it('dia 31 (e 29, 30) em fevereiro vira 28; em ano bissexto 29', () => {
    expect(vencimentoOriginal('2027-02-01', 31)).toBe('2027-02-28')
    expect(vencimentoOriginal('2027-02-01', 29)).toBe('2027-02-28')
    expect(vencimentoOriginal('2028-02-01', 31)).toBe('2028-02-29')
    expect(vencimentoOriginal('2028-02-01', 30)).toBe('2028-02-29')
  })
  it('fevereiro no domingo passa para março (o mês continua sendo fevereiro)', () => {
    const m = M('a', '2027-02-01', vencimentoOriginal('2027-02-01', 31))
    expect(vencimento(m)).toBe('2027-03-01')
    expect(m.competencia).toBe('2027-02-01')
  })
  it('sábado vai para segunda (Nubank 26/12/2026)', () => {
    expect(proximoDiaUtil('2026-12-26')).toBe('2026-12-28')
    expect(motivoAjuste('2026-12-26')).toBe('sábado')
  })
  it('feriado no meio da semana vai para o dia seguinte (Tiradentes 2027, quarta)', () => {
    expect(proximoDiaUtil('2027-04-21')).toBe('2027-04-22')
    expect(motivoAjuste('2027-04-21')).toBe('Tiradentes')
  })
  it('feriado + fim de semana (Natal 2026 na sexta → segunda 28)', () => {
    expect(proximoDiaUtil('2026-12-25')).toBe('2026-12-28')
  })
  it('Carnaval empurra dois dias (segunda 08/02/2027 → quarta 10)', () => {
    expect(proximoDiaUtil('2027-02-08')).toBe('2027-02-10')
  })
  it('Sexta Santa + fim de semana (26/03/2027 → segunda 29)', () => {
    expect(proximoDiaUtil('2027-03-26')).toBe('2027-03-29')
  })
  it('dia útil fica igual', () => {
    expect(proximoDiaUtil('2026-12-10')).toBe('2026-12-10')
  })
  it('data corrigida à mão vale só naquele mês e ganha do ajuste', () => {
    const dez = M('a', '2026-12-01', '2026-12-26', { vencimento_manual: '2026-12-23' })
    const jan = M('a', '2027-01-01', '2027-01-26')
    expect(vencimento(dez)).toBe('2026-12-23')
    expect(vencimento(jan)).toBe('2027-01-26')
  })
})

describe('situação e atraso', () => {
  const m = M('a', '2026-12-01', '2026-12-10')
  it('próxima, hoje, atrasada', () => {
    expect(situacao(m, '2026-12-09')).toBe('proxima')
    expect(situacao(m, '2026-12-10')).toBe('hoje')
    expect(situacao(m, '2026-12-11')).toBe('atrasada')
    expect(diasAtraso(m, '2026-12-14')).toBe(4)
  })
  it('paga com atraso continua paga e guarda os dias de atraso', () => {
    const p = { ...m, pago_em: '2026-12-15' }
    expect(situacao(p, '2027-01-20')).toBe('paga')
    expect(diasAtraso(p, '2027-01-20')).toBe(5)
  })
  it('atraso conta a partir do dia útil, não do dia original', () => {
    const s = M('n', '2026-12-01', '2026-12-26', { pago_em: '2026-12-28' }) // sábado → segunda
    expect(diasAtraso(s, '2026-12-30')).toBe(0)
  })
})

describe('meses gerados pelo calendário', () => {
  it('cria do mês inicial até o mês que vem, mesmo sem nada pago', () => {
    const novos = mesesFaltando([C('agua', 10)], [], '2027-02-14')
    expect(novos.map((n) => n.competencia)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01'])
  })
  it('não duplica o que já existe', () => {
    const ja = [{ conta_id: 'agua', competencia: '2026-12-01' }, { conta_id: 'agua', competencia: '2027-01-01' }]
    expect(mesesFaltando([C('agua', 10)], ja, '2026-12-14')).toEqual([])
  })
  it('respeita o último mês (Nubank até julho de 2027)', () => {
    const nu = C('nubank', 26, { mes_fim: '2027-07-01' })
    const novos = mesesFaltando([nu], [], '2027-12-01')
    expect(novos.at(-1)!.competencia).toBe('2027-07-01')
    expect(novos).toHaveLength(8)
  })
  it('conta inativa não gera meses', () => {
    expect(mesesFaltando([C('x', 5, { ativa: false })], [], '2026-12-14')).toEqual([])
  })
  it('dia 31 gerado já vem dentro do mês', () => {
    const novos = mesesFaltando([C('x', 31, { mes_inicio: '2027-02-01' })], [], '2027-02-10')
    expect(novos.map((n) => n.vencimento_original)).toEqual(['2027-02-28', '2027-03-31'])
  })
})

describe('visão do mês e resumo', () => {
  const contas = [C('agua', 10, { valor_padrao: 100 }), C('cpfl', 8), C('nubank', 26)]
  const meses = [
    M('agua', '2026-11-01', '2026-11-10'),                                   // mês passado, não paga
    M('agua', '2026-12-01', '2026-12-10', { pago_em: '2026-12-12', valor: 98.5, pago_por: 'eu' }),
    M('cpfl', '2026-12-01', '2026-12-08'),                                  // atrasada, sem valor
    M('nubank', '2026-12-01', '2026-12-26', { valor: 1200 }),               // próxima
  ]
  it('separa atrasadas (inclui meses anteriores), próximas e pagas, com totais', () => {
    const v = visaoDoMes(meses, contas, '2026-12-01', '2026-12-14')
    expect(v.atrasadas.map((m) => m.id)).toEqual(['agua2026-11-01', 'cpfl2026-12-01'])
    expect(v.proximas.map((m) => m.id)).toEqual(['nubank2026-12-01'])
    expect(v.pagas.map((m) => m.id)).toEqual(['agua2026-12-01'])
    expect(v.totalPago).toBe(98.5)
    expect(v.totalAberto).toBe(1300) // 100 estimado (água nov) + 1200; CPFL sem valor
    expect(v.abertoEstimado).toBe(true)
    expect(v.semValor).toBe(1)
  })
  it('mês passado não puxa atrasadas de outros meses', () => {
    const v = visaoDoMes(meses, contas, '2026-11-01', '2026-12-14')
    expect(v.atrasadas.map((m) => m.id)).toEqual(['agua2026-11-01'])
  })
  it('topo do Início: atrasadas + as de hoje, nunca as pagas', () => {
    expect(contasDoDia(meses, '2026-12-08').map((m) => m.id)).toEqual(['agua2026-11-01', 'cpfl2026-12-01'])
  })
  it('resumo soma total e por quem pagou', () => {
    const r = resumoDoMes([...meses, M('nubank', '2026-12-01', '2026-12-26', { id: 'x', valor: 50, pago_em: '2026-12-29', pago_por: 'irene' })], '2026-12-01')
    expect(r.total).toBe(148.5)
    expect(r.porPessoa.map(({ pessoa, total, qtd }) => ({ pessoa, total, qtd }))).toEqual([{ pessoa: 'eu', total: 98.5, qtd: 1 }, { pessoa: 'irene', total: 50, qtd: 1 }])
    expect(r.pagasComAtraso).toBe(2) // água paga 12 (venceu 10); nubank pago 29 (venceu 28)
  })
})

describe('paga sem valor', () => {
  it('não entra no total pago (nem com o valor padrão)', () => {
    const cs = [C('cpfl', 8, { valor_padrao: 180 })]
    const ms = [M('cpfl', '2026-12-01', '2026-12-08', { pago_em: '2026-12-14', pago_por: 'eu' })]
    const v = visaoDoMes(ms, cs, '2026-12-01', '2026-12-14')
    expect(v.totalPago).toBe(0)
    expect(v.pagasSemValor).toBe(1)
    expect(resumoDoMes(ms, '2026-12-01')).toMatchObject({ total: 0, semValor: 1 })
  })
})

describe('casal (v13): partes e quem pagou', () => {
  const P = (mes: string, pessoa: string, valor: number | null, pago_em: string | null = null): ContaParte =>
    ({ id: mes + pessoa, conta_mes_id: mes, pessoa, valor, pago_em })
  const cs = [C('cartao', 26, { tipo_id: 'cartao', compartilhada: true }), C('luz', 8, { tipo_id: 'casa', compartilhada: true }), C('agua', 10, { tipo_id: 'casa' })]
  const fatura = M('cartao', '2027-01-01', '2027-01-26')
  it('valor do mês = soma das partes quando não há valor anotado (1000 + 1500 = 2500)', () => {
    const ps = [P(fatura.id, 'lucas', 1000), P(fatura.id, 'irene', 1500)]
    expect(valorDe(fatura, cs[0], ps)).toEqual({ valor: 2500, estimado: false })
  })
  it('valor anotado ganha da soma das partes', () => {
    expect(valorDe({ ...fatura, valor: 2600 }, cs[0], [P(fatura.id, 'lucas', 1000)]).valor).toBe(2600)
  })
  it('resumo conta cada parte paga para quem pagou, mesmo com a outra faltando', () => {
    const ps = [P(fatura.id, 'lucas', 1000, '2027-01-20'), P(fatura.id, 'irene', 1500)]
    const r = resumoDoMes([fatura], '2027-01-01', cs, ps)
    expect(r.total).toBe(1000)
    expect(r.porPessoa.map((x) => [x.pessoa, x.total])).toEqual([['lucas', 1000]])
  })
  it('resumo: quanto cada um pagou e quanto disso foi com a casa', () => {
    const luz = M('luz', '2027-01-01', '2027-01-08', { valor: 200, pago_em: '2027-01-08', pago_por: 'irene' })
    const agua = M('agua', '2027-01-01', '2027-01-10', { valor: 90, pago_em: '2027-01-10', pago_por: 'lucas' })
    const ps = [P(fatura.id, 'lucas', 1000, '2027-01-20'), P(fatura.id, 'irene', 1500, '2027-01-25')]
    const r = resumoDoMes([luz, agua, { ...fatura, pago_em: '2027-01-25' }], '2027-01-01', cs, ps)
    expect(r.total).toBe(2790)
    const lucas = r.porPessoa.find((x) => x.pessoa === 'lucas')!
    const irene = r.porPessoa.find((x) => x.pessoa === 'irene')!
    expect(lucas.total).toBe(1090)
    expect(irene.total).toBe(1700)
    expect(irene.porTipo).toEqual([{ tipo: 'cartao', total: 1500 }, { tipo: 'casa', total: 200 }])
    expect(lucas.porTipo.find((t) => t.tipo === 'casa')!.total).toBe(90)
  })
  it('total pago da visão do mês usa a soma das partes', () => {
    const ps = [P(fatura.id, 'lucas', 1000, '2027-01-20'), P(fatura.id, 'irene', 1500, '2027-01-25')]
    const v = visaoDoMes([{ ...fatura, pago_em: '2027-01-25' }], cs, '2027-01-01', '2027-01-26', ps)
    expect(v.totalPago).toBe(2500)
  })
  it('mês dividido ainda aberto: a parte paga entra no pago e sai do aberto (bate com o resumo)', () => {
    const ps = [P(fatura.id, 'lucas', 1000, '2027-01-20'), P(fatura.id, 'irene', 1500)]
    const v = visaoDoMes([fatura], cs, '2027-01-01', '2027-01-21', ps)
    expect(v).toMatchObject({ totalPago: 1000, totalAberto: 1500, partesPagas: 1 })
    expect(resumoDoMes([fatura], '2027-01-01', cs, ps).total).toBe(v.totalPago)
  })
  it('mês gerado leva o dono da conta (o app da Irene cria meses da conta do Lucas)', () => {
    const [n] = mesesFaltando([C('luz', 8, { user_id: 'lucas', compartilhada: true })], [], '2026-12-01')
    expect(n.user_id).toBe('lucas')
  })
})

describe('valor digitado', () => {
  it('aceita formatos brasileiros', () => {
    expect(lerValor('R$ 1.234,56')).toBe(1234.56)
    expect(lerValor('98,5')).toBe(98.5)
    expect(lerValor('98.5')).toBe(98.5)
    expect(lerValor('')).toBeNull()
  })
})

describe('restanteDaDivisao', () => {
  it('a outra pessoa fica com o que falta do total', () => {
    expect(restanteDaDivisao(250, 100)).toBe(150)
    expect(restanteDaDivisao(152.3, 52.1)).toBe(100.2)
  })
  it('sem total ou sem parte, não preenche', () => {
    expect(restanteDaDivisao(null, 100)).toBeNull()
    expect(restanteDaDivisao(250, null)).toBeNull()
  })
  it('parte maior que o total deixa a outra em zero', () => {
    expect(restanteDaDivisao(100, 120)).toBe(0)
  })
})

describe('resumo: conta dividida numa linha só', () => {
  const P = (mes: string, pessoa: string, valor: number | null, pago_em: string | null = null): ContaParte =>
    ({ id: mes + pessoa, conta_mes_id: mes, pessoa, valor, pago_em })
  const mp = M('mp', '2026-12-01', '2026-12-07', { pago_em: '2026-12-08' })
  const agua = M('agua', '2026-12-01', '2026-12-10', { valor: 83.43, pago_em: '2026-12-09', pago_por: 'lucas' })
  it('Mercado Pago pago pelos dois vira 1 linha "Lucas + Irene" com a soma', () => {
    const ps = [P(mp.id, 'lucas', 1500, '2026-12-07'), P(mp.id, 'irene', 1047.69, '2026-12-08')]
    const r = resumoDoMes([mp, agua], '2026-12-01', [], ps)
    expect(r.pagamentos).toHaveLength(3)
    expect(r.contasPagas).toHaveLength(2)
    const linha = r.contasPagas.find((x) => x.mes.id === mp.id)!
    expect(linha).toMatchObject({ pessoas: ['lucas', 'irene'], valor: 2547.69, pago_em: '2026-12-08', parcial: false })
    expect(linha.partes).toEqual([{ pessoa: 'lucas', valor: 1500 }, { pessoa: 'irene', valor: 1047.69 }])
    expect(r.contasPagas.find((x) => x.mes.id === agua.id)).toMatchObject({ pessoas: ['lucas'], partes: [], valor: 83.43 })
    expect(r.total).toBe(2631.12)
  })
  it('só uma parte paga: linha parcial', () => {
    const aberto = { ...mp, pago_em: null }
    const r = resumoDoMes([aberto], '2026-12-01', [], [P(mp.id, 'lucas', 1500, '2026-12-07'), P(mp.id, 'irene', 1047.69)])
    expect(r.contasPagas).toEqual([expect.objectContaining({ pessoas: ['lucas'], valor: 1500, parcial: true })])
  })
})
