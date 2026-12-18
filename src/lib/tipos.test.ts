import { describe, expect, it } from 'vitest'
import { aprenderTipo, detectarTipo } from './tipos'
import { avaliar, lancamentosDe, type Ocorrencia } from './motor'
import { previsaoHoje, textoExcesso, type DadosMotor } from './motorApp'

describe('tipo pelo título (etapa 3)', () => {
  it('reconhece pela lista, sem acento e sem maiúscula', () => {
    expect(detectarTipo('Academia às 7h')).toBe('fisico')
    expect(detectarTipo('Pagar boleto da CPFL')).toBe('mental')
    expect(detectarTipo('Reunião com cliente')).toBe('social')
    expect(detectarTipo('Ir ao dentista')).toBe('autocuidado')
    expect(detectarTipo('Meditação')).toBe('descanso')
    expect(detectarTipo('Xyz qualquer')).toBeNull()
  })
  it('a primeira palavra que bate decide ("Marcar dentista" é mental)', () => {
    expect(detectarTipo('Marcar dentista')).toBe('mental')
  })
  it('aprende a correção e ela vale antes da lista', () => {
    const c = aprenderTipo('Ver sogra', 'descanso')
    expect(c).toEqual({ sogra: 'descanso' })  // "ver" é curta demais para aprender
    expect(detectarTipo('Almoço na sogra', c)).toBe('descanso')
  })
  it('corrigir de volta para o tipo da lista apaga a correção', () => {
    expect(aprenderTipo('Ver sogra', 'social', { sogra: 'descanso' })).toEqual({})
  })
})

const t = (s: string) => new Date(s)
const oc = (regra: Partial<Ocorrencia['regra']>, feitaEm: Date | null = null): Ocorrencia => ({
  id: 'x', titulo: 'X', dia: '2026-12-20', feitaEm, pulada: false,
  regra: { alvo: 'mp', peso: 2, horario: null, tolerancia_min: 0, ...regra },
})

describe('Autocuidado e Descanso recuperam', () => {
  it('o valor do gasto vira recuperação', () => {
    const a = avaliar(oc({ alvo: 'ambos', gasto: 10, recupera: true }, t('2026-12-20T10:00')), t('2026-12-20T12:00'))
    expect(lancamentosDe([a], { escudos: new Set() })[0]).toMatchObject({ hp: 5, mp: 5 })
  })
})

describe('alerta de excesso', () => {
  const vazio = { missoes: [], conclusoes: [], tarefas: [], compromissos: [], doses: [], agua: [], registros: [], escudos: [], config: undefined } as DadosMotor
  const agora = t('2026-12-20T09:00')
  const pend = (regra: Partial<Ocorrencia['regra']>, id = Math.random().toString()) => ({ ocorrencia: { ...oc(regra), id } })
  it('soma o que falta hoje; o que recupera desconta', () => {
    const p = previsaoHoje(vazio, [pend({ alvo: 'mp', gasto: 30 }), pend({ alvo: 'mp', gasto: 25 }), pend({ alvo: 'ambos', gasto: 10, recupera: true })], agora)
    expect(p).toMatchObject({ hp: 0, mp: 50 })
  })
  it('itens de outro dia não entram; o item do formulário entra', () => {
    const futuro = { ocorrencia: { ...oc({ gasto: 40 }), dia: '2026-12-21' } }
    expect(previsaoHoje(vazio, [futuro], agora, { alvo: 'hp', gasto: 20 })).toMatchObject({ hp: 20, mp: 0 })
  })
  it('avisa só quando passa da barra', () => {
    expect(textoExcesso({ hp: 0, mp: 60, itens: 2 }, { hp: 70, mp: 45 })).toContain('60 de MP e você tem 45')
    expect(textoExcesso({ hp: 10, mp: 40, itens: 2 }, { hp: 70, mp: 45 })).toBeNull()
  })
  it('evento seu de hoje com gasto, ainda por vir, entra', () => {
    const ev = { id: 'e', user_id: 'u', titulo: 'Festa', inicio: '2026-12-20T19:00:00', duracao_min: 120, lembrete_min: 0, local: null, notas: null,
      repete: null, repete_dias: [], energia: 'mp', gasto: 30, created_at: '' }
    expect(previsaoHoje({ ...vazio, compromissos: [ev] } as unknown as DadosMotor, [], agora)).toMatchObject({ mp: 30 })
  })
})
