import { createClient } from '@supabase/supabase-js'
import { armazenamentoNativo, nativo } from './ponte'

import { ANON, URL } from './projeto'
export { ANON, URL }

export const supabase = createClient(URL, ANON, {
  auth: {
    persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
    // No celular a sessão fica no armazenamento nativo, para os widgets também conseguirem gravar.
    ...(nativo ? { storage: armazenamentoNativo } : {}),
  },
})
