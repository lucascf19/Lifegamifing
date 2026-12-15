// Cronômetro regressivo da tarefa: só lembrete, não pontua nem tira pontos.
// O andamento fica no aparelho (localStorage) e o aviso de "tempo esgotado" é uma
// notificação local. Nada vai para o banco.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { agendarFimCronometro, cancelarFimCronometro } from './notify'

/** Rodando: termina em `fim` (ms). Pausado: guarda o que faltava. */
export type Cronometro = { fim: number; restante?: undefined } | { fim?: undefined; restante: number }

const CHAVE = 'lg-cronometros'
const ouvintes = new Set<() => void>()
let cache: Record<string, Cronometro> | null = null

function ler(): Record<string, Cronometro> {
  if (cache) return cache
  try { cache = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') ?? {} } catch { cache = {} }
  return cache!
}
function gravar(novo: Record<string, Cronometro>) {
  cache = novo
  try { localStorage.setItem(CHAVE, JSON.stringify(novo)) } catch { /* sem espaço: segue só em memória */ }
  ouvintes.forEach((f) => f())
}
function assinar(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f) } }

export function cronometroDe(tarefaId: string): Cronometro | null { return ler()[tarefaId] ?? null }

export function iniciarCronometro(tarefaId: string, titulo: string, minutos: number, agora = Date.now()) {
  const fim = agora + minutos * 60_000
  gravar({ ...ler(), [tarefaId]: { fim } })
  agendarFimCronometro(tarefaId, titulo, new Date(fim)).catch(() => undefined)
}

export function pausarCronometro(tarefaId: string, agora = Date.now()) {
  const c = ler()[tarefaId]
  if (!c?.fim) return
  gravar({ ...ler(), [tarefaId]: { restante: Math.max(0, c.fim - agora) } })
  cancelarFimCronometro(tarefaId).catch(() => undefined)
}

export function retomarCronometro(tarefaId: string, titulo: string, agora = Date.now()) {
  const c = ler()[tarefaId]
  if (c?.restante === undefined) return
  const fim = agora + c.restante
  gravar({ ...ler(), [tarefaId]: { fim } })
  agendarFimCronometro(tarefaId, titulo, new Date(fim)).catch(() => undefined)
}

export function cancelarCronometro(tarefaId: string) {
  const todos = ler()
  if (!(tarefaId in todos)) return
  const { [tarefaId]: _, ...resto } = todos
  gravar(resto)
  cancelarFimCronometro(tarefaId).catch(() => undefined)
}

/** Estado do cronômetro de uma tarefa, atualizado quando muda. */
export function useCronometro(tarefaId: string): Cronometro | null {
  return useSyncExternalStore(assinar, () => ler()[tarefaId] ?? null)
}

/** "Agora" que anda sozinho (para contagens na tela). Só liga o relógio quando `ligado`. */
export function useAgora(ligado: boolean, passoMs = 1000): number {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    if (!ligado) return
    setAgora(Date.now())
    const id = window.setInterval(() => setAgora(Date.now()), passoMs)
    return () => window.clearInterval(id)
  }, [ligado, passoMs])
  return agora
}
