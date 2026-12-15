// Peças comuns às ferramentas do conector (respostas, erros e campos de entrada).
import { z } from 'npm:zod@^4.3.6'

// deno-lint-ignore no-explicit-any
export type Cliente = any
export type Resposta = { content: { type: 'text'; text: string }[]; isError?: boolean }

export const ok = (dados: unknown): Resposta => ({ content: [{ type: 'text', text: JSON.stringify(dados) }] })
export const erro = (msg: string): Resposta => ({ content: [{ type: 'text', text: msg }], isError: true })
export function falhou(e: { message: string } | null) {
  if (e) throw new Error(e.message)
}

export const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use AAAA-MM-DD')
export const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use HH:MM (24 h)')
export const id = z.string().uuid()
export const peso = z.number().int().min(1).max(4)
  .describe('Peso: 1 Leve, 2 Moderado (padrão), 3 Alto, 4 Crítico.')

/** "08:00:00" → "08:00" (null fica null). */
export const hhmm = (h: string | null | undefined) => h?.slice(0, 5) ?? null
/** numeric do Postgres chega como string. */
export const num = (v: unknown) => (v == null ? null : Number(v))
