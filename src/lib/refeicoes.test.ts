import { describe, expect, it } from 'vitest'
import { danosRefeicao } from './refeicoes'
import { danosRefeicoes, type DadosMotor } from './motorApp'

const D = '2026-12-20'
const h = (hh: number, mm = 0) => new Date(2026, 11, 20, hh, mm)
const soma = (g: { xp: number; hp: number }[]) => g.reduce((s, x) => ({ xp: s.xp + x.xp, hp: s.hp + x.hp }), { xp: 0, hp: 0 })
const base = { dia: D, item: 'almoco', horario: '12:30', comidaEm: null, puladaEm: null }

describe('refeição não registrada (v6 etapa 2)', () => {
  it('dentro da tolerância não tira nada', () => {
    expect(danosRefeicao({ ...base, agora: h(13, 29) })).toEqual([])
  })
  it('cresce: −5 até 1h, −10 até 2h, −15 depois (teto)', () => {
    expect(soma(danosRefeicao({ ...base, agora: h(13, 31) }))).toEqual({ xp: -5, hp: -5 })
    expect(soma(danosRefeicao({ ...base, agora: h(14, 31) }))).toEqual({ xp: -10, hp: -10 })
    expect(soma(danosRefeicao({ ...base, agora: h(15, 31) }))).toEqual({ xp: -15, hp: -15 })
    expect(soma(danosRefeicao({ ...base, agora: h(22) }))).toEqual({ xp: -15, hp: -15 })
  })
  it('comeu no horário: sem dano', () => {
    expect(danosRefeicao({ ...base, comidaEm: h(12, 40), agora: h(22) })).toEqual([])
  })
  it('comeu atrasado de verdade: sem dano, só o XP cai 10% a cada hora depois do limite (13:30)', () => {
    // 14:45 → 2ª hora de atraso: −20% de 5 XP = −1
    expect(soma(danosRefeicao({ ...base, comidaEm: h(14, 45), agora: h(22), xpBase: 5 }))).toEqual({ xp: -1, hp: 0 })
    // 22:48 → 10 horas: −100% (a recarga de HP continua, vem do registro)
    expect(soma(danosRefeicao({ ...base, comidaEm: h(22, 48), agora: h(23), xpBase: 5 }))).toEqual({ xp: -5, hp: 0 })
    // marcou às 22:48, mas comeu no horário: nada
    expect(danosRefeicao({ ...base, comidaEm: h(12, 30), agora: h(23), xpBase: 5 })).toEqual([])
  })
  it('"não vou comer": só o dano mínimo, e para de crescer', () => {
    expect(soma(danosRefeicao({ ...base, puladaEm: h(11), agora: h(22) }))).toEqual({ xp: -5, hp: -5 })
    expect(soma(danosRefeicao({ ...base, puladaEm: h(14, 0), agora: h(22) }))).toEqual({ xp: -5, hp: -5 })
    expect(soma(danosRefeicao({ ...base, puladaEm: h(15, 0), agora: h(22) }))).toEqual({ xp: -10, hp: -10 })
  })
  it('escudo: não tira XP, mas a energia continua real', () => {
    expect(soma(danosRefeicao({ ...base, escudo: true, agora: h(22) }))).toEqual({ xp: 0, hp: -15 })
  })
  it('antes de começar a valer, nada', () => {
    expect(danosRefeicao({ ...base, dia: '2026-12-18', agora: new Date(2026, 11, 18, 23) })).toEqual([])
  })
})

describe('refeições no app', () => {
  const d = (extra: Partial<DadosMotor>): DadosMotor => ({
    missoes: [], conclusoes: [], tarefas: [], compromissos: [], doses: [], agua: [], registros: [], escudos: [], config: {} as DadosMotor['config'], ...extra,
  })
  it('as três refeições sem registro no fim do dia: −45', () => {
    expect(soma(danosRefeicoes(d({}), D, h(23)))).toEqual({ xp: -45, hp: -45 })
  })
  it('rotina Refeições desligada: nada', () => {
    expect(danosRefeicoes(d({ config: { desligadas: ['refeicao'] } as DadosMotor['config'] }), D, h(23))).toEqual([])
  })
  it('usa o registro (comida ou "não vou comer")', () => {
    const reg = (item: string, hh: number, pulada = false) => ({ id: item, dia: D, tipo: 'refeicao', item, minutos: null, inicio: null, fim: null, xp: 0, hp: 0, mp: 0, pulada, created_at: h(hh).toISOString() })
    const g = danosRefeicoes(d({ registros: [reg('cafe', 8), reg('almoco', 11, true)] as DadosMotor['registros'] }), D, h(23))
    expect(soma(g)).toEqual({ xp: -20, hp: -20 }) // almoço avisado −5, jantar −15
  })
})
