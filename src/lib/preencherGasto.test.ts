import { describe, expect, it } from 'vitest'
import { gastosAPreencher, sugestaoPara } from './preencherGasto'
import type { Compromisso, Config, Missao, Tarefa } from './types'

const perfil = { folego: 'M', ritmo: 'P', energia_social: 'decido', feito_em: '2026-12-18' }
const cfg = { perfil } as unknown as Config
const t = (p: Partial<Tarefa>) => ({ id: 't', titulo: 'x', gasto: 0, concluida_em: null, energia: 'mp', peso: 2, ...p }) as Tarefa
const m = (p: Partial<Missao>) => ({ id: 'm', titulo: 'x', gasto: null, energia: 'hp', peso: 2, ...p }) as Missao
const e = (p: Partial<Compromisso>) => ({ id: 'e', titulo: 'x', gasto: 0, user_id: 'eu', inicio: '2026-12-20T10:00:00-03:00', repete: null, energia: 'mp', ...p }) as Compromisso
const hoje = new Date('2026-12-18T12:00:00-03:00')

describe('preencher gastos em 0', () => {
  it('sugestão pelo tipo e pela classe; sem tipo, 10', () => {
    expect(sugestaoPara('estudar para a prova', null, cfg)).toBe(8)
    expect(sugestaoPara('qualquer coisa', null, cfg)).toBe(10)
    expect(sugestaoPara('qualquer coisa', 'fisico', cfg)).toBe(12)
    expect(sugestaoPara('qualquer coisa', null, undefined)).toBe(10)
  })
  it('só itens em aberto, sem gasto, e só meus eventos de hoje em diante (ou que repetem)', () => {
    const r = gastosAPreencher({
      config: cfg, userId: 'eu',
      tarefas: [t({ id: 'a' }), t({ id: 'b', gasto: 7 }), t({ id: 'c', concluida_em: '2026-12-17T10:00:00Z' })],
      missoes: [m({ id: 'h1' }), m({ id: 'h2', gasto: 5 })],
      compromissos: [e({ id: 'e1' }), e({ id: 'e2', inicio: '2026-12-10T10:00:00-03:00' }), e({ id: 'e3', inicio: '2026-12-10T10:00:00-03:00', repete: 'semanal' }), e({ id: 'e4', user_id: 'outro' })],
    }, hoje)
    expect(r.map((x) => x.id)).toEqual(['a', 'h1', 'e1', 'e3'])
    expect(r[0].chave).toBe('tarefa:x')
    expect(r[1].chave).toBe('missao:h1')
  })
})
