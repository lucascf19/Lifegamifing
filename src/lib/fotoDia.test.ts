import { describe, expect, it } from 'vitest'
import { montarFotoDia, opcoesDoLink, OPCOES_PADRAO, type DadosFoto } from './fotoDia'
import type { Compromisso, Lembrete, Missao, Tarefa } from './types'

const agora = new Date(2026, 11, 15, 10, 0)   // terça, 15/12/2026 10:00
const comp = (extra: Partial<Compromisso>) => ({ id: 'c1', user_id: 'u', titulo: 'Dentista', inicio: new Date(2026, 11, 15, 14, 0).toISOString(),
  duracao_min: 60, local: 'Centro', repete: null, repete_dias: [], ...extra }) as unknown as Compromisso
const tarefa = (extra: Partial<Tarefa>) => ({ id: 't1', user_id: 'u', titulo: 'Pagar boleto', prazo: 'curto', prioridade: 2, data_limite: '2026-12-15',
  hora: null, concluida_em: null, ...extra }) as unknown as Tarefa
const habito = (extra: Partial<Missao>) => ({ id: 'm1', user_id: 'u', titulo: 'Academia', tipo: 'rotina', arquivada: false, dias: [], horario: null,
  excecoes: [], regras: [], ...extra }) as unknown as Missao
const lembrete = (extra: Partial<Lembrete>) => ({ id: 'l1', user_id: 'u', titulo: 'Aniversário da mãe', dia: '1960-12-15', hora: null, repete: 'anual', notas: null, created_at: '', ...extra }) as Lembrete

const vazio: DadosFoto = { compromissos: [], missoes: [], conclusoes: [], tarefas: [], lembretes: [], remedios: [], doses: [], contas: [], contaMeses: [] }

describe('print do dia', () => {
  const dados: DadosFoto = {
    ...vazio,
    compromissos: [comp({})],
    tarefas: [tarefa({}), tarefa({ id: 't2', titulo: 'Ligar pro banco', concluida_em: '2026-12-15T12:00:00Z' }), tarefa({ id: 't3', data_limite: '2026-12-16', titulo: 'Amanhã' })],
    missoes: [habito({}), habito({ id: 'm2', titulo: 'Meditar', horario: '07:30:00' })],
    conclusoes: [{ id: 'x', missao_id: 'm2', compromisso_id: null, dia: '2026-12-15' } as never],
    lembretes: [lembrete({}), lembrete({ id: 'l2', user_id: 'parceiro', titulo: 'Do outro' })],
  }

  it('só hoje, com tudo do padrão e o que foi feito marcado', () => {
    const f = montarFotoDia(dados, OPCOES_PADRAO, false, 'u', agora)
    expect(f.dias.map((d) => d.dia)).toEqual(['2026-12-15'])
    expect(f.dias[0].itens.map((i) => [i.tipo, i.titulo, i.hora, i.feito])).toEqual([
      ['lembrete', 'Aniversário da mãe', null, false],
      ['habito', 'Meditar', '07:30', true],
      ['evento', 'Dentista', '14:00', false],
      ['tarefa', 'Pagar boleto', null, false],
      ['tarefa', 'Ligar pro banco', null, true],
      ['habito', 'Academia', null, false],
    ])
  })

  it('respeita os checkboxes e o "Ocupado"', () => {
    const f = montarFotoDia(dados, { ...OPCOES_PADRAO, habitos: false, tarefas: false, lembretes: false }, true, 'u', agora)
    expect(f.dias[0].itens).toEqual([{ tipo: 'evento', titulo: 'Ocupado', hora: '14:00', ate: '15:00', detalhe: null, feito: false }])
  })

  it('amanhã só quando marcado', () => {
    const f = montarFotoDia(dados, { ...OPCOES_PADRAO, amanha: true }, false, 'u', agora)
    expect(f.dias.map((d) => d.dia)).toEqual(['2026-12-15', '2026-12-16'])
    expect(f.dias[1].itens.find((i) => i.tipo === 'tarefa')?.titulo).toBe('Amanhã')
  })

  it('link antigo (sem opções) continua só com eventos', () => {
    expect(opcoesDoLink(undefined)).toMatchObject({ eventos: true, habitos: false, tarefas: false, lembretes: false, remedios: false, contas: false })
  })
})
