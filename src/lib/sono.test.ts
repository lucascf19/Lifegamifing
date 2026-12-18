import { describe, expect, it } from 'vitest'
import { dividaDeSono, emocao, inicioDoDia, tipoNoite, type Noite } from './sono'

const n = (dia: string, qualidade: Noite['qualidade'], horas: number | null = 8, extra: Partial<Noite> = {}): Noite =>
  ({ dia, qualidade, minutos: horas == null ? null : horas * 60, ...extra })

describe('tipo da noite', () => {
  it('ruim pela sensação ou por mais de 1 h abaixo da meta', () => {
    expect(tipoNoite(n('2026-12-10', 1), 8)).toBe('ruim')
    expect(tipoNoite(n('2026-12-10', 4, 6.5), 8)).toBe('ruim') // se sentiu ótimo, mas dormiu 1h30 a menos
  })
  it('boa só com sensação boa E horas perto da meta', () => {
    expect(tipoNoite(n('2026-12-10', 3, 7.5), 8)).toBe('boa')
    expect(tipoNoite(n('2026-12-10', 3, 7.25), 8)).toBe('ok') // 45 min a menos
    expect(tipoNoite(n('2026-12-10', 2, 8), 8)).toBe('ok')
  })
  it('registro antigo sem qualidade vale pelas horas', () => {
    expect(tipoNoite(n('2026-12-10', null, 8), 8)).toBe('boa')
    expect(tipoNoite(n('2026-12-10', null, 5), 8)).toBe('ruim')
  })
})

describe('dívida de sono', () => {
  it('ruim soma, boa paga 1, ok não muda; máximo 4; hoje não conta', () => {
    const ns = [n('2026-12-01', 0), n('2026-12-02', 1), n('2026-12-03', 2), n('2026-12-04', 1), n('2026-12-05', 3), n('2026-12-06', 0)]
    expect(dividaDeSono(ns, '2026-12-06', 8)).toBe(2) // 1,2,2,3,2 — a de hoje (06) fica de fora
    const muitas = ['01', '02', '03', '04', '05', '06'].map((d) => n(`2026-12-${d}`, 0))
    expect(dividaDeSono(muitas, '2026-12-07', 8)).toBe(4)
  })
})

describe('começo do dia', () => {
  it('exemplo do desenho: Ruim (62) com 3 noites ruins → 47', () => {
    const ns = [n('2026-12-07', 1), n('2026-12-08', 1), n('2026-12-09', 0), n('2026-12-10', 1)]
    expect(inicioDoDia(ns, '2026-12-10', 8)).toMatchObject({ hp: 47, mp: 47, divida: 3, checkin: true })
  })
  it('corpo/cabeça cansada tira 15 só daquela barra; piso de 30', () => {
    expect(inicioDoDia([n('2026-12-10', 4, 8, { corpo_cansado: true })], '2026-12-10', 8)).toMatchObject({ hp: 85, mp: 100 })
    const ruins = ['06', '07', '08', '09'].map((d) => n(`2026-12-${d}`, 0))
    expect(inicioDoDia([...ruins, n('2026-12-10', 0, 4, { cabeca_cansada: true })], '2026-12-10', 8)).toMatchObject({ hp: 30, mp: 30 })
  })
  it('sem check-in: começa como Ok, menos a dívida', () => {
    expect(inicioDoDia([n('2026-12-09', 0)], '2026-12-10', 8)).toMatchObject({ hp: 70, mp: 70, checkin: false })
  })
})

describe('emoção', () => {
  it('mostra qual barra está acabando', () => {
    expect(emocao(30, 80, 0, 15)).toBe('corpo')
    expect(emocao(80, 30, 0, 15)).toBe('cabeca')
    expect(emocao(20, 20, 0, 15)).toBe('exausto')
    expect(emocao(80, 80, 2, 9)).toBe('sono')
    expect(emocao(80, 80, 2, 15)).toBe('radiante')
    expect(emocao(60, 50, 0, 15)).toBe('bem')
  })
})
