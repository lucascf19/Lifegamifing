// O conector (edge function mcp) usa uma cópia da regra de urgentes: as duas têm de ser iguais.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const ler = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const corpo = (s: string) => s.replace(/^[\s\S]*\/\/ --- fim dos tipos ---\n/, '')

describe('regra de urgentes no conector', () => {
  it('é a mesma do app', () => {
    expect(corpo(ler('../../supabase/functions/mcp/urgentes_regras.ts'))).toBe(corpo(ler('./urgentes.ts')))
  })
})
