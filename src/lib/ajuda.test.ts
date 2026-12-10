import { describe, expect, it } from 'vitest'
import { aplicarMudancas, desligadasDoNivel, mudancasDoNivel } from './ajuda'

describe('nível de ajuda', () => {
  it('conta nova: leve desliga tudo, moderado só deixa o essencial, intenso liga tudo', () => {
    expect(desligadasDoNivel('leve')).toHaveLength(5)
    expect(desligadasDoNivel('moderado')).toEqual(['remedios', 'higiene'])
    expect(desligadasDoNivel('intenso')).toEqual([])
  })
  it('trocar de nível lista o que liga e o que desliga', () => {
    expect(mudancasDoNivel('moderado', [])).toEqual({ ligar: [], desligar: ['remedios', 'higiene'] })
    expect(mudancasDoNivel('intenso', ['higiene'])).toEqual({ ligar: ['higiene'], desligar: [] })
    expect(mudancasDoNivel('leve', ['sono'])).toEqual({ ligar: [], desligar: ['agua', 'refeicao', 'remedios', 'higiene'] })
  })
  it('só aplica o que a pessoa deixou marcado', () => {
    expect(aplicarMudancas(['sono'], [], ['agua'])).toEqual(['agua', 'sono'])
    expect(aplicarMudancas(['sono', 'higiene'], ['higiene'], [])).toEqual(['sono'])
  })
})
