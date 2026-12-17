// Peças comuns das páginas do site (redefinir senha, excluir conta).
import { createClient } from '@supabase/supabase-js'
import { ANON, URL } from '../src/lib/projeto'
import './estilo.css'

export const supabase = (detectar = false) =>
  createClient(URL, ANON, { auth: { persistSession: false, detectSessionInUrl: detectar } })

/** Cria um elemento com texto (sempre como texto, nunca como HTML). */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, texto?: string, classe?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (texto) e.textContent = texto
  if (classe) e.className = classe
  return e
}

export function campo(tipo: string, placeholder: string, autocomplete: string) {
  const i = el('input'); i.type = tipo; i.required = true; i.placeholder = placeholder; i.autocomplete = autocomplete as AutoFill
  return i
}

export function traduzir(msg: string) {
  if (/invalid login credentials/i.test(msg)) return 'e-mail ou senha errados.'
  if (/email not confirmed/i.test(msg)) return 'confirme o e-mail antes.'
  if (/same.*password|different from the old/i.test(msg)) return 'a senha nova precisa ser diferente da antiga.'
  if (/at least|weak|short/i.test(msg)) return 'senha fraca: use pelo menos 6 caracteres.'
  if (/fetch|network/i.test(msg)) return 'sem conexão com o servidor.'
  return msg
}
