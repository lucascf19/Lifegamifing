import { describe, expect, it } from 'vitest'
import { ajustarGasto, chaveItem, contar, feitosHoje, MAX_POR_DIA, PERGUNTAS_POR_ITEM, podePerguntar, textoMudanca, textoResultado, type ItemResultado } from './aprendizado'
import type { DadosItens } from './aprendizado'

const item = (x: Partial<ItemResultado> = {}): ItemResultado => ({ tipo: 'tarefa', id: 't1', titulo: 'Ligar banco', alvo: 'mp', gasto: 15, recupera: false, xp: 25, ...x })

describe('janela de resultado (etapa 4)', () => {
  it('mostra o resultado em palavras', () => {
    expect(textoResultado(item({ alvo: 'hp', gasto: 6 }))).toBe('🎉 +25 XP ao custo de apenas 6 HP!')
    expect(textoResultado(item({ gasto: 0 }))).toBe('🎉 +25 XP sem gastar energia!')
    expect(textoResultado(item({ alvo: 'ambos', gasto: 10, recupera: true }))).toBe('🎉 +25 XP e ainda recuperou 5 HP e 5 MP!')
  })
  it('"mais" sobe ~20%, "menos" desce ~20%, "esperado" mantém', () => {
    expect(ajustarGasto(15, 'mp', null, 'mais')).toBe(18)
    expect(ajustarGasto(15, 'mp', null, 'menos')).toBe(12)
    expect(ajustarGasto(15, 'mp', null, 'esperado')).toBe(15)
  })
  it('só vale o lado que o item usa; com "ambos" cada lado pesa metade', () => {
    expect(ajustarGasto(15, 'mp', 'mais', null)).toBe(15)
    expect(ajustarGasto(20, 'ambos', 'mais', 'esperado')).toBe(22)
    expect(ajustarGasto(20, 'ambos', 'mais', 'menos')).toBe(20)
  })
  it('valores pequenos ainda mudam; sem gasto e "mais" começa em 5', () => {
    expect(ajustarGasto(2, 'mp', null, 'mais')).toBe(3)
    expect(ajustarGasto(0, 'mp', null, 'mais')).toBe(5)
    expect(ajustarGasto(0, 'mp', null, 'menos')).toBe(0)
  })
  it('a resposta aparece na hora', () => {
    expect(textoMudanca(item(), 18)).toBe('Anotado: isso te cansa mais do que eu achava. A partir de agora: −18 MP em vez de −15 MP.')
  })
  it('pergunta só enquanto aprende o item e no máximo 5 por dia', () => {
    const k = chaveItem(item())
    let a = contar(undefined, k, '2026-12-20')
    expect(podePerguntar(a, k, '2026-12-20')).toBe(true)
    for (let i = 1; i < PERGUNTAS_POR_ITEM; i++) a = contar(a, k, `2026-12-${21 + i}`)
    expect(podePerguntar(a, k, '2026-12-31')).toBe(false)
    let b = contar(undefined, 'x0', '2026-12-20')
    for (let i = 1; i < MAX_POR_DIA; i++) b = contar(b, `x${i}`, '2026-12-20')
    expect(podePerguntar(b, 'novo', '2026-12-20')).toBe(false)
    expect(podePerguntar(b, 'novo', '2026-12-21')).toBe(true)
  })
  it('tarefa que repete conta pelo título', () => {
    expect(chaveItem(item({ id: 'a', titulo: 'Lavar Louça' }))).toBe(chaveItem(item({ id: 'b', titulo: 'lavar louça' })))
  })
  it('resumo da noite lista o que foi feito hoje', () => {
    const d = {
      tarefas: [{ id: 't', titulo: 'Relatório', energia: 'mp', gasto: 20, peso: 2, concluida_em: '2026-12-20T15:00:00', created_at: '' }],
      missoes: [], compromissos: [], conclusoes: [], config: undefined, userId: 'u',
      registros: [{ id: 'r', dia: '2026-12-20', tipo: 'refeicao', item: 'almoco', pulada: false }],
    } as unknown as DadosItens
    expect(feitosHoje(d, new Date(2026, 11, 20, 21)).map((i) => i.titulo)).toEqual(['Relatório', 'Almoço'])
  })
})
