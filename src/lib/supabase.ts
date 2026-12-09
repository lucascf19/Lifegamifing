import { createClient } from '@supabase/supabase-js'
import { armazenamentoNativo, nativo } from './ponte'

// Chave "anon" do Supabase: é pública por definição (vai dentro de todo app).
// Quem protege os dados são as regras RLS no banco — cada usuário só vê o que é dele.
export const URL = import.meta.env.VITE_SUPABASE_URL || 'https://jvcxkriotebdqadjeysg.supabase.co'
export const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2Y3hrcmlvdGViZHFhZGpleXNnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzExODA1MDgsImV4cCI6MjA4Njc1NjUwOH0._jyX_A-N4Cnj-FLtRzBFF4zooav3dedUhS5zl5ZitYA'

export const supabase = createClient(URL, ANON, {
  auth: {
    persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
    // No celular a sessão fica no armazenamento nativo, para os widgets também conseguirem gravar.
    ...(nativo ? { storage: armazenamentoNativo } : {}),
  },
})
