import { describe, expect, it } from 'vitest'
import { filtrarNotas, itensOrdenados, itensParaTexto, nomeDaNota, notaVazia, ordenarNotas, proximaOrdem, textoParaItens } from './notasLogica'
import type { Nota, NotaItem } from './types'

const item = (texto: string, ordem: number, feito = false): NotaItem => ({ id: texto, nota_id: 'n', texto, feito, ordem })
const nota = (p: Partial<Nota>): Nota => ({
  id: p.titulo ?? 'x', user_id: 'u', tipo: 'texto', titulo: '', texto: '', cor: null, fixada: false, arquivada: false,
  compartilhada: false, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', itens: [], ...p,
})

describe('notas', () => {
  it('fixadas primeiro, depois a mais recente', () => {
    const r = ordenarNotas([
      nota({ titulo: 'velha', updated_at: '2026-12-01T00:00:00Z' }),
      nota({ titulo: 'nova', updated_at: '2026-12-10T00:00:00Z' }),
      nota({ titulo: 'fixa', fixada: true, updated_at: '2026-11-01T00:00:00Z' }),
    ])
    expect(r.map((n) => n.titulo)).toEqual(['fixa', 'nova', 'velha'])
  })

  it('busca sem acento acha título, texto e itens; separa arquivadas', () => {
    const ns = [
      nota({ titulo: 'Mercado', tipo: 'lista', itens: [item('Café', 0)] }),
      nota({ titulo: 'Prateleira', texto: '80 cm' }),
      nota({ titulo: 'Velha', texto: 'cafe antigo', arquivada: true }),
    ]
    expect(filtrarNotas(ns, 'cafe').map((n) => n.titulo)).toEqual(['Mercado'])
    expect(filtrarNotas(ns, '80').map((n) => n.titulo)).toEqual(['Prateleira'])
    expect(filtrarNotas(ns, 'cafe', true).map((n) => n.titulo)).toEqual(['Velha'])
    expect(filtrarNotas(ns, '')).toHaveLength(2)
  })

  it('itens marcados descem, mantendo a ordem', () => {
    const r = itensOrdenados([item('c', 2), item('a', 0, true), item('b', 1)])
    expect(r.map((i) => i.texto)).toEqual(['b', 'c', 'a'])
    expect(proximaOrdem([item('a', 0), item('b', 5)])).toBe(6)
    expect(proximaOrdem([])).toBe(0)
  })

  it('texto vira lista e lista vira texto', () => {
    expect(textoParaItens('- leite\n\n• pão\n[x] café\n[ ] ovos\n  arroz  ')).toEqual([
      { texto: 'leite', feito: false }, { texto: 'pão', feito: false }, { texto: 'café', feito: true },
      { texto: 'ovos', feito: false }, { texto: 'arroz', feito: false },
    ])
    expect(itensParaTexto([item('pão', 1), item('café', 2, true), item('leite', 0)])).toBe('leite\npão\n[x] café')
  })

  it('nome e nota vazia', () => {
    expect(nomeDaNota(nota({ titulo: '', texto: 'Ideia boa\nmais' }))).toBe('Ideia boa')
    expect(nomeDaNota(nota({ tipo: 'lista', itens: [item('leite', 0)] }))).toBe('leite')
    expect(nomeDaNota(nota({}))).toBe('Nota sem título')
    expect(notaVazia(nota({ titulo: '  ' }))).toBe(true)
    expect(notaVazia(nota({ itens: [item('a', 0)] }))).toBe(false)
  })
})
