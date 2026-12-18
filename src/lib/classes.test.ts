import { describe, expect, it } from 'vitest'
import { CLASSES, PERGUNTAS, classeDosEixos, desenhoDaClasse, gastoSugerido, recuperaDe, resultado, toleranciaPadrao, type Perfil } from './classes'
import type { Config } from './types'

const perfil = (p: Partial<Perfil>): Perfil => ({ folego: 'M', ritmo: 'P', energia_social: 'decido', feito_em: '2026-12-18', ...p })
const cfg = (p?: Partial<Perfil>) => ({ perfil: p ? perfil(p) : undefined }) as Config

describe('classes', () => {
  it('4 classes, uma para cada combinação de fôlego e ritmo, cada uma com um desenho diferente', () => {
    expect(new Set(CLASSES.map((c) => c.eixos)).size).toBe(4)
    expect(new Set(CLASSES.map((c) => c.desenho)).size).toBe(4)
    expect(classeDosEixos('M', 'L').id).toBe('focado')
    expect(desenhoDaClasse('guardiao')).toBe('guerreiro')
    expect(desenhoDaClasse('mago')).toBe('mago')
  })
  it('3 perguntas por eixo, maioria de 2 decide', () => {
    for (const e of ['folego', 'ritmo']) expect(PERGUNTAS.filter((p) => p.eixo === e)).toHaveLength(3)
    expect(resultado(Array(6).fill('a'))).toEqual({ folego: 'M', ritmo: 'P' })
    expect(resultado(Array(6).fill('b'))).toEqual({ folego: 'C', ritmo: 'L' })
    // fôlego: b, b, a → C; ritmo: a, b, b → L
    expect(resultado(['b', 'a', 'b', 'b', 'a', 'b'])).toEqual({ folego: 'C', ritmo: 'L' })
  })
  it('fôlego: o lado forte gasta menos; sem teste ou sem tipo, nada é sugerido', () => {
    expect(gastoSugerido('mental', perfil({ folego: 'M' }))).toBe(8)
    expect(gastoSugerido('fisico', perfil({ folego: 'M' }))).toBe(12)
    expect(gastoSugerido('fisico', perfil({ folego: 'C' }))).toBe(8)
    expect(gastoSugerido('social', perfil({}))).toBe(10)
    expect(gastoSugerido('mental', null)).toBeNull()
    expect(gastoSugerido(null, perfil({}))).toBeNull()
  })
  it('ritmo: Planejado 30 min, Livre e sem teste 1 h', () => {
    expect(toleranciaPadrao(perfil({ ritmo: 'P' }))).toBe(30)
    expect(toleranciaPadrao(perfil({ ritmo: 'L' }))).toBe(60)
    expect(toleranciaPadrao(null)).toBe(60)
  })
  it('gasta ou recupera: o item manda; senão, social segue a preferência e o resto o tipo', () => {
    expect(recuperaDe(true, 'mental', cfg())).toBe(true)
    expect(recuperaDe(false, 'descanso', cfg())).toBe(false)
    expect(recuperaDe(null, 'social', cfg({ energia_social: 'recupera' }))).toBe(true)
    expect(recuperaDe(null, 'social', cfg({ energia_social: 'gasta' }))).toBe(false)
    expect(recuperaDe(null, 'social', cfg({ energia_social: 'decido' }))).toBe(false)
    expect(recuperaDe(undefined, 'descanso', cfg())).toBe(true)
    expect(recuperaDe(undefined, 'fisico', undefined)).toBe(false)
  })
})
