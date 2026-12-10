import { describe, expect, it } from 'vitest'
import { aplicarMudancas, desligadasDoNivel, mudancasDoNivel } from './ajuda'

describe('nível de ajuda', () => {
  it('conta nova: leve desliga tudo, moderado só deixa o essencial, intenso liga tudo', () => {
    expect(desligadasDoNivel('leve')).toHaveLength(8)
    expect(desligadasDoNivel('moderado')).toEqual(['remedios', 'movimento', 'casa', 'higiene', 'foco'])
    expect(desligadasDoNivel('intenso')).toEqual([])
  })
  it('trocar de nível lista o que liga e o que desliga', () => {
    expect(mudancasDoNivel('moderado', [])).toEqual({ ligar: [], desligar: ['remedios', 'movimento', 'casa', 'higiene', 'foco'] })
    expect(mudancasDoNivel('intenso', ['higiene', 'foco'])).toEqual({ ligar: ['higiene', 'foco'], desligar: [] })
    expect(mudancasDoNivel('leve', ['casa'])).toEqual({ ligar: [], desligar: ['agua', 'refeicao', 'remedios', 'movimento', 'sono', 'higiene', 'foco'] })
  })
  it('só aplica o que a pessoa deixou marcado', () => {
    expect(aplicarMudancas(['casa'], [], ['agua'])).toEqual(['agua', 'casa'])
    expect(aplicarMudancas(['casa', 'foco'], ['foco'], [])).toEqual(['casa'])
  })
})
