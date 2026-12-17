// Consentimento para os dados de saúde (LGPD, art. 11, I: consentimento específico e destacado).
// Fica guardado nos metadados do usuário no Supabase Auth, com a versão dos termos e a data.
// Quando a política mudar de forma relevante, suba VERSAO_TERMOS: todos veem a tela de novo.
import type { User } from '@supabase/supabase-js'
import { supabase } from './supabase'

export const VERSAO_TERMOS = '2026-12-16'

export type Consentimento = { versao: string; em: string; saude: true }

export function novoConsentimento(): Consentimento {
  return { versao: VERSAO_TERMOS, em: new Date().toISOString(), saude: true }
}

export function temConsentimento(u: User | null | undefined): boolean {
  const c = (u?.user_metadata as { consentimento?: Partial<Consentimento> } | undefined)?.consentimento
  return !!c && c.versao === VERSAO_TERMOS && c.saude === true
}

export async function registrarConsentimento() {
  const { error } = await supabase.auth.updateUser({ data: { consentimento: novoConsentimento() } })
  if (error) throw error
}

/** Apaga a conta e todos os dados (migration v19). Só pelo app ou pela web, nunca pelo conector. */
export async function excluirMinhaConta(confirmacao: string) {
  const { error } = await supabase.rpc('excluir_minha_conta', { p_confirmacao: confirmacao })
  if (error) throw error
}
