import { describe, expect, it } from 'vitest'
import { avaliar, lancamentosDe, DANO_ATRASO, DANO_FALHA, GASTO_POR_ESFORCO, XP_POR_PESO, type Ocorrencia, type PassoOcorrencia } from './motor'
import { passosDaOcorrencia } from './motorApp'
import type { Tarefa } from './types'

// Os testes rodam com TZ=America/Sao_Paulo (ver package.json).
const t = (s: string) => new Date(s)
const semEscudo = { escudos: new Set<string>() }
const passo = (id: string, peso: 1 | 2 | 3 | 4, feitaEm: Date | null = null): PassoOcorrencia => ({ id, titulo: id, peso, feitaEm })
// Tarefa com data e hora 10:00, tolerância 60 → limite 11:00.
const tarefa = (passos: PassoOcorrencia[], feitaEm: Date | null = null): Ocorrencia => ({
  id: 'tarefa:x', titulo: 'Lavar roupa', dia: '2026-12-10', pulada: false, feitaEm, passos,
  regra: { alvo: 'mp', peso: Math.max(...passos.map((p) => p.peso)) as 1 | 2 | 3 | 4, horario: '10:00', tolerancia_min: 60 },
})
const lanc = (o: Ocorrencia, agora: Date) => lancamentosDe([avaliar(o, agora)], semEscudo)

describe('passo a passo', () => {
  it('ganho = soma dos passos, só quando a tarefa inteira está feita', () => {
    const ps = [passo('a', 1, t('2026-12-10T09:00')), passo('b', 2, t('2026-12-10T09:30')), passo('c', 3, t('2026-12-10T10:30'))]
    const l = lanc(tarefa(ps, t('2026-12-10T10:30')), t('2026-12-10T12:00'))
    expect(l).toHaveLength(1)
    expect(l[0].xp).toBe(XP_POR_PESO[1] + XP_POR_PESO[2] + XP_POR_PESO[3])
    // A energia vem do esforço da tarefa (médio), não dos passos.
    expect(l[0].mp).toBe(-GASTO_POR_ESFORCO[2])
  })

  it('pendente com passos feitos não ganha nada ainda', () => {
    const ps = [passo('a', 2, t('2026-12-10T09:00')), passo('b', 2)]
    expect(lanc(tarefa(ps), t('2026-12-10T10:00'))).toEqual([])
  })

  it('cada passo atrasado perde conforme o próprio peso', () => {
    const ps = [passo('a', 1, t('2026-12-10T10:00')), passo('b', 1, t('2026-12-10T11:30')), passo('c', 4, t('2026-12-10T12:00'))]
    const l = lanc(tarefa(ps, t('2026-12-10T12:00')), t('2026-12-10T13:00'))
    const danos = l.filter((x) => x.tipo === 'atraso')
    expect(danos.map((x) => x.xp)).toEqual([-DANO_ATRASO[1], -DANO_ATRASO[4]])
    expect(danos[0].ref).toBe('tarefa:x:passo:b')
  })

  it('estourou o prazo: só os passos que faltam contam como falha, cada um com seu peso', () => {
    const ps = [passo('a', 3, t('2026-12-10T09:00')), passo('b', 1), passo('c', 4)]
    const l = lanc(tarefa(ps), t('2026-12-10T11:00'))
    expect(l.every((x) => x.tipo === 'falha')).toBe(true)
    expect(l.map((x) => x.xp)).toEqual([-DANO_FALHA[1], -DANO_FALHA[4]])
  })

  it('escudo zera as perdas dos passos', () => {
    const ps = [passo('a', 4)]
    const l = lancamentosDe([avaliar(tarefa(ps), t('2026-12-11T09:00'))], { escudos: new Set(['2026-12-10']) })
    expect(l.every((x) => x.xp === 0 && x.mp === 0 && x.hp === 0)).toBe(true)
  })

  it('passos marcados junto com a conclusão usam o horário da tarefa ("fiz antes")', () => {
    const base = { id: 'x', titulo: 't', prazo: 'curto', prioridade: 2, data_limite: '2026-12-10', energia: 'mp', peso: 2, tolerancia_min: 60,
      feito_em: '2026-12-10T12:00:00Z', notas: null, hora: '10:00', duracao_min: null, repete: null, repete_dias: [], anterior: null,
      concluida_em: '2026-12-10T20:00:00Z', xp: 0, hp: 0, mp: 0, created_at: '2026-12-01T00:00:00Z' } as unknown as Tarefa
    const tf: Tarefa = { ...base, passos: [
      { id: 'a', tarefa_id: 'x', ordem: 0, titulo: 'a', peso: 1, intervalo_min: null, cronometro: false, feito_em: '2026-12-10T11:00:00Z' },
      { id: 'b', tarefa_id: 'x', ordem: 1, titulo: 'b', peso: 2, intervalo_min: null, cronometro: false, feito_em: '2026-12-10T20:00:00Z' },
    ] }
    const ps = passosDaOcorrencia(tf, new Date(tf.feito_em!))!
    expect(ps.map((p) => p.feitaEm!.toISOString())).toEqual(['2026-12-10T11:00:00.000Z', '2026-12-10T12:00:00.000Z'])
    expect(passosDaOcorrencia({ ...base, passos: [] }, null)).toBeUndefined()
  })
})

import { proximoAlarmePasso, textoContagem, textoIntervalo } from './passos'
import type { TarefaPasso } from './types'

describe('alarme relativo dos passos', () => {
  const p = (id: string, feito: string | null, intervalo: number | null = null): TarefaPasso =>
    ({ id, tarefa_id: 'x', ordem: 0, titulo: id, peso: 2, intervalo_min: intervalo, cronometro: false, feito_em: feito })
  const tf = (passos: TarefaPasso[], concluida: string | null = null) => ({ id: 'x', titulo: 'Lavar', concluida_em: concluida, passos }) as unknown as Tarefa

  it('toca X min depois de marcar o passo anterior', () => {
    const a = proximoAlarmePasso(tf([p('maquina', '2026-12-15T13:00:00Z'), p('estender', null, 60), p('recolher', null, 120)]))
    expect(a?.passo.id).toBe('estender')
    expect(a?.quando.toISOString()).toBe('2026-12-15T14:00:00.000Z')
  })
  it('sem alarme, anterior não feito ou tarefa concluída: nada', () => {
    expect(proximoAlarmePasso(tf([p('a', '2026-12-15T13:00:00Z'), p('b', null)]))).toBeNull()
    expect(proximoAlarmePasso(tf([p('a', null), p('b', null, 30)]))).toBeNull()
    expect(proximoAlarmePasso(tf([p('a', '2026-12-15T13:00:00Z'), p('b', null, 30)], '2026-12-15T13:10:00Z'))).toBeNull()
  })
  it('textos', () => {
    expect(textoIntervalo(45)).toBe('45 min')
    expect(textoIntervalo(90)).toBe('1h30')
    expect(textoIntervalo(120)).toBe('2h')
    expect(textoContagem(61_000)).toBe('01:01')
    expect(textoContagem(3_725_000)).toBe('1:02:05')
    expect(textoContagem(-5)).toBe('00:00')
  })
})
