import { describe, expect, it } from 'vitest'
import {
  alertas, avaliar, dividir, escudosDisponiveis, estadoDe, lancamentosDe, limiteDe, resumoDoDia, saldoEscudos, simularDia,
  DANO_ATRASO, DANO_FALHA, ENERGIA_BASE, ENERGIA_POR_PESO, XP_POR_PESO,
  type Ocorrencia, type Regra, type Lancamento,
} from './motor'

// Os testes rodam com TZ=America/Sao_Paulo (ver package.json).
const t = (s: string) => new Date(s) // "2026-12-10T08:30" = hora local
const regra = (r: Partial<Regra> = {}): Regra => ({ alvo: 'mp', peso: 2, horario: null, tolerancia_min: 0, ...r })
const oc = (o: Partial<Omit<Ocorrencia, 'regra'>> & { regra?: Partial<Regra> } = {}): Ocorrencia => ({
  id: o.id ?? 'm1', titulo: o.titulo ?? 'Missão', dia: o.dia ?? '2026-12-10',
  feitaEm: o.feitaEm ?? null, pulada: o.pulada ?? false, ligaBuff: o.ligaBuff, regra: regra(o.regra),
})
const semEscudo = { escudos: new Set<string>() }

describe('janela de tolerância', () => {
  it('limite = horário + tolerância, podendo virar o dia', () => {
    expect(limiteDe('2026-12-10', regra({ horario: '08:00', tolerancia_min: 60 }))).toEqual(t('2026-12-10T09:00'))
    expect(limiteDe('2026-12-10', regra({ horario: '23:30', tolerancia_min: 180 }))).toEqual(t('2026-12-11T02:30'))
    expect(limiteDe('2026-12-10', regra({ horario: null, tolerancia_min: 0 }))).toEqual(t('2026-12-11T00:00'))
  })

  it('classifica no prazo, atrasada, falhou e pendente', () => {
    const r = { horario: '08:00', tolerancia_min: 60 }
    expect(avaliar(oc({ regra: r, feitaEm: t('2026-12-10T08:59') }), t('2026-12-10T12:00')).status).toBe('no_prazo')
    expect(avaliar(oc({ regra: r, feitaEm: t('2026-12-10T09:01') }), t('2026-12-10T12:00')).status).toBe('atrasada')
    expect(avaliar(oc({ regra: r }), t('2026-12-10T09:00')).status).toBe('falhou')
    const p = avaliar(oc({ regra: r }), t('2026-12-10T08:40'))
    expect(p.status).toBe('pendente')
    expect(p.faltamMin).toBe(20)
  })

  it('"não vou hoje" livra peso 1–3, mas não o crítico', () => {
    expect(avaliar(oc({ pulada: true, regra: { peso: 3 } }), t('2026-12-11T10:00')).status).toBe('pulada')
    expect(avaliar(oc({ pulada: true, regra: { peso: 4 } }), t('2026-12-11T10:00')).status).toBe('falhou')
  })
})

describe('ganho e dano por peso e atributo', () => {
  it('ambos divide 50/50', () => {
    expect(dividir('ambos', 15)).toEqual({ hp: 8, mp: 7 })
    expect(dividir('hp', 10)).toEqual({ hp: 10, mp: 0 })
  })

  it('no prazo: XP e energia integrais', () => {
    const a = avaliar(oc({ regra: { peso: 3, alvo: 'hp' }, feitaEm: t('2026-12-10T10:00') }), t('2026-12-10T12:00'))
    const [g] = lancamentosDe([a], semEscudo)
    expect(g).toMatchObject({ tipo: 'ganho', xp: XP_POR_PESO[3], hp: ENERGIA_POR_PESO[3], mp: 0 })
  })

  it('atrasada: XP integral + dano de atraso no atributo (o saldo ainda é positivo)', () => {
    const a = avaliar(oc({ regra: { peso: 2, horario: '08:00' }, feitaEm: t('2026-12-10T11:00') }), t('2026-12-10T12:00'))
    const l = lancamentosDe([a], semEscudo)
    expect(l.map((x) => x.tipo)).toEqual(['ganho', 'atraso'])
    expect(l[1].mp).toBe(-DANO_ATRASO[2])
    expect(l[0].mp + l[1].mp).toBeGreaterThan(0)
  })

  it('falha: dano no horário do limite, sem XP', () => {
    const a = avaliar(oc({ regra: { peso: 4, alvo: 'hp', horario: '08:00', tolerancia_min: 60 } }), t('2026-12-10T12:00'))
    const [f] = lancamentosDe([a], semEscudo)
    expect(f).toMatchObject({ tipo: 'falha', xp: 0, hp: -DANO_FALHA[4], quando: t('2026-12-10T09:00') })
  })

  it('desfazer = apagar a conclusão → volta a ser falha (nada guardado para corrigir)', () => {
    const feita = oc({ regra: { horario: '08:00' }, feitaEm: t('2026-12-10T07:50') })
    const desfeita = { ...feita, feitaEm: null }
    const agora = t('2026-12-10T12:00')
    expect(estadoDe('2026-12-10', { ocorrencias: [feita], ganhosProntos: [], escudos: new Set(), agora }).estado.mp)
      .toBe(ENERGIA_BASE + ENERGIA_POR_PESO[2])
    expect(estadoDe('2026-12-10', { ocorrencias: [desfeita], ganhosProntos: [], escudos: new Set(), agora }).estado.mp)
      .toBe(ENERGIA_BASE - DANO_FALHA[2])
  })

  it('bônus de Jornada: +25% de XP nas 24h seguintes, não na própria tarefa', () => {
    const longa = oc({ id: 'longa', ligaBuff: true, feitaEm: t('2026-12-10T09:00') })
    const depois = oc({ id: 'm2', feitaEm: t('2026-12-10T10:00') })
    const { lancamentos } = estadoDe('2026-12-10', { ocorrencias: [longa, depois], ganhosProntos: [], escudos: new Set(), agora: t('2026-12-10T12:00') })
    expect(lancamentos.find((l) => l.ref === 'longa')!.xp).toBe(XP_POR_PESO[2])
    expect(lancamentos.find((l) => l.ref === 'm2')!.xp).toBe(Math.round(XP_POR_PESO[2] * 1.25))
  })
})

describe('exaustão', () => {
  const l = (h: string, o: Partial<Lancamento>): Lancamento => ({
    ref: h, titulo: '', tipo: 'ganho', quando: t(`2026-12-10T${h}`), dia: '2026-12-10', alvo: 'mp', peso: 2, xp: 0, hp: 0, mp: 0, mods: [], ...o,
  })

  it('HP < 30 corta pela metade o MP e o XP de missões mentais, na ordem do dia', () => {
    const e = simularDia('2026-12-10', [
      l('09:00', { tipo: 'falha', alvo: 'hp', hp: -20 }),          // HP 40 → 20: exausto
      l('10:00', { alvo: 'mp', xp: 25, mp: 16 }),                  // vale metade
      l('11:00', { alvo: 'hp', xp: 25, hp: 15 }),                  // HP 35: sai da exaustão
      l('12:00', { alvo: 'mp', xp: 25, mp: 16 }),                  // inteiro de novo
    ], false)
    const [, m1, , m2] = e.lancamentos
    expect(m1).toMatchObject({ xp: 13, mp: 8, mods: ['exaustao'] })
    expect(m2).toMatchObject({ xp: 25, mp: 16, mods: [] })
    expect(e).toMatchObject({ hp: 35, mp: 40 + 8 + 16, exausto: false })
  })

  it('em "ambos" só a metade de MP é cortada; o XP fica', () => {
    const e = simularDia('2026-12-10', [
      l('09:00', { tipo: 'falha', alvo: 'hp', hp: -15 }),
      l('10:00', { alvo: 'ambos', xp: 25, hp: 8, mp: 8 }),
    ], false)
    expect(e.lancamentos[1]).toMatchObject({ xp: 25, hp: 8, mp: 4 })
  })

  it('HP e MP ficam entre 0 e 100', () => {
    const e = simularDia('2026-12-10', [l('09:00', { tipo: 'falha', alvo: 'hp', hp: -80 }), l('10:00', { alvo: 'mp', mp: 200 })], false)
    expect(e.hp).toBe(0)
    expect(e.mp).toBe(100)
  })
})

describe('escudo', () => {
  const comEscudo = { escudos: new Set(['2026-12-10']) }
  const falha = (peso: 1 | 2 | 3 | 4) =>
    lancamentosDe([avaliar(oc({ id: `p${peso}`, regra: { peso, horario: '08:00' } }), t('2026-12-10T12:00'))], comEscudo)[0]

  it('zera a perda de todos os pesos, inclusive crítico', () => {
    for (const p of [1, 2, 3, 4] as const) expect(falha(p)).toMatchObject({ mp: 0, mods: ['escudo-zera'] })
  })

  it('item do dia de escudo feito atrasado depois não cobra', () => {
    const o = oc({ id: 'x', dia: '2026-12-10', regra: { peso: 4, horario: '08:00' }, feitaEm: t('2026-12-11T09:00') })
    const l = lancamentosDe([avaliar(o, t('2026-12-11T12:00'))], comEscudo)
    expect(l.filter((x) => x.tipo === 'atraso' || x.tipo === 'falha').every((x) => x.hp === 0 && x.mp === 0)).toBe(true)
  })

  it('XP do dia de escudo conta para a recompensa', () => {
    const e = estadoDe('2026-12-10', { ocorrencias: [oc({ feitaEm: t('2026-12-10T10:00') })], ganhosProntos: [], escudos: comEscudo.escudos, agora: t('2026-12-10T12:00') }).estado
    expect(e.xp).toBe(XP_POR_PESO[2])
    expect(e.xpRecompensa).toBe(XP_POR_PESO[2])
  })

  it('cargas: 1 por semana (segunda +1), guarda até 2, sem bônus de dias consistentes', () => {
    // 2026-12-07 é segunda.
    const d = (dia: string, consistente: boolean, escudo = false) => ({ dia, consistente, escudo })
    expect(saldoEscudos([d('2026-12-07', true)]).saldo).toBe(1)
    const cinco = ['07', '08', '09', '10', '11'].map((x) => d(`2026-12-${x}`, true))
    expect(saldoEscudos(cinco).saldo).toBe(1) // sem bônus
    expect(saldoEscudos([...cinco, d('2026-12-14', false)]).saldo).toBe(2) // não usou: guarda
    expect(saldoEscudos([...cinco, d('2026-12-14', false), d('2026-12-21', false)]).saldo).toBe(2) // teto 2
    const usou = saldoEscudos([d('2026-12-08', false, true), d('2026-12-09', false, true)])
    expect(usou).toMatchObject({ saldo: 0, semCarga: ['2026-12-09'] })
    expect(saldoEscudos([d('2026-12-08', false, true), d('2026-12-14', false)]).saldo).toBe(1) // segunda dá +1
  })

  it('escudos disponíveis no modo clássico também', () => {
    expect(escudosDisponiveis(new Set(), '2026-12-10', '2026-12-07')).toEqual({ saldo: 1, ativo: false })
    expect(escudosDisponiveis(new Set(['2026-12-08']), '2026-12-10', '2026-12-07').saldo).toBe(0)
    expect(escudosDisponiveis(new Set(['2026-12-10']), '2026-12-10', '2026-12-07')).toEqual({ saldo: 0, ativo: true })
    expect(escudosDisponiveis(new Set(), '2026-12-21', '2026-12-07').saldo).toBe(2)
  })

  it('dia consistente = algo no prazo e nenhuma falha de peso 3+', () => {
    const agora = t('2026-12-11T12:00')
    const ok = avaliar(oc({ id: 'a', feitaEm: t('2026-12-10T10:00') }), agora)
    const falhaLeve = avaliar(oc({ id: 'b', regra: { peso: 1, horario: '08:00' } }), agora)
    const falhaAlta = avaliar(oc({ id: 'c', regra: { peso: 3, horario: '08:00' } }), agora)
    expect(resumoDoDia('2026-12-10', [ok, falhaLeve], false).consistente).toBe(true)
    expect(resumoDoDia('2026-12-10', [ok, falhaAlta], false).consistente).toBe(false)
  })
})

describe('alertas da tela Início', () => {
  it('avisam peso alto/crítico e mostram no máximo 2', () => {
    const agora = t('2026-12-10T08:40')
    const av = [1, 2, 3, 4].map((p) => avaliar(oc({ id: `p${p}`, titulo: `P${p}`, regra: { peso: p as 1, horario: '08:00', tolerancia_min: 60 } }), agora))
    const estado = simularDia('2026-12-10', [], false)
    expect(alertas(av, estado, 1).map((a) => a.ref)).toEqual(['p4', 'p3'])
    expect(alertas(av, estado, 1, 9).map((a) => a.ref)).toEqual(['p4', 'p3'])
  })

  it('sugere o escudo depois de 2 falhas no dia, se houver carga', () => {
    const agora = t('2026-12-10T20:00')
    const av = ['a', 'b'].map((id) => avaliar(oc({ id, regra: { horario: '08:00' } }), agora))
    const estado = simularDia('2026-12-10', [], false)
    expect(alertas(av, estado, 1).some((a) => a.tipo === 'escudo')).toBe(true)
    expect(alertas(av, estado, 0).some((a) => a.tipo === 'escudo')).toBe(false)
  })
})
