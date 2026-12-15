// O conector do Claude (supabase/functions/mcp) usa uma cópia das regras do Financeiro.
// Este teste garante que a cópia não fica para trás quando financeiro.ts muda.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const ler = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('regras do Financeiro no conector', () => {
  it('são a mesma coisa que src/lib/financeiro.ts', () => {
    const app = ler('./financeiro.ts').replace(/^[\s\S]*?from '\.\/types'\n/, '')
    const conector = ler('../../supabase/functions/mcp/financeiro_regras.ts').replace(/^[\s\S]*\/\/ --- fim dos tipos ---\n/, '')
    expect(conector).toBe(app)
  })
})
