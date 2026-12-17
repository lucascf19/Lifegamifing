import { describe, expect, it, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { VERSAO_TERMOS, novoConsentimento, temConsentimento } from './consentimento'
import type { User } from '@supabase/supabase-js'

const u = (meta: Record<string, unknown>) => ({ user_metadata: meta }) as unknown as User

describe('consentimento LGPD', () => {
  it('conta antiga, sem registro: precisa aceitar', () => {
    expect(temConsentimento(u({}))).toBe(false)
  })
  it('versão antiga dos termos: precisa aceitar de novo', () => {
    expect(temConsentimento(u({ consentimento: { versao: '2000-01-01', em: 'x', saude: true } }))).toBe(false)
  })
  it('versão atual com saúde autorizada: entra direto', () => {
    expect(temConsentimento(u({ consentimento: novoConsentimento() }))).toBe(true)
    expect(novoConsentimento().versao).toBe(VERSAO_TERMOS)
  })
  it('sem a parte de saúde não vale', () => {
    expect(temConsentimento(u({ consentimento: { versao: VERSAO_TERMOS, em: 'x' } }))).toBe(false)
  })
})
