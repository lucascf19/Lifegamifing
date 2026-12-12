// Ordem das tarefas: por dia; dentro do dia, a ordem manual (arrastar) vem antes;
// sem ordem manual, vale hora, prioridade e nome.
import type { Tarefa } from './types'

type T = Pick<Tarefa, 'data_limite' | 'hora' | 'prioridade' | 'titulo'> & { ordem?: number | null }

export function compararTarefas(a: T, b: T): number {
  return (a.data_limite ?? '9999').localeCompare(b.data_limite ?? '9999')
    || (a.ordem ?? Infinity) - (b.ordem ?? Infinity)
    || (a.hora ?? '99').localeCompare(b.hora ?? '99')
    || a.prioridade - b.prioridade
    || a.titulo.localeCompare(b.titulo)
}

/** Move `id` para a posição de `alvo`, só se forem do mesmo dia. Devolve a lista nova (ou a mesma). */
export function moverNaLista<X extends { id: string; data_limite: string | null }>(lista: X[], id: string, alvo: string): X[] {
  const de = lista.findIndex((x) => x.id === id), para = lista.findIndex((x) => x.id === alvo)
  if (de < 0 || para < 0 || de === para || lista[de].data_limite !== lista[para].data_limite) return lista
  const nova = [...lista]
  const [item] = nova.splice(de, 1)
  nova.splice(para, 0, item)
  return nova
}

/** Ids do dia de `id`, na ordem da lista: é o que se grava como ordem 0, 1, 2… */
export function idsDoMesmoDia<X extends { id: string; data_limite: string | null }>(lista: X[], id: string): string[] {
  const dia = lista.find((x) => x.id === id)?.data_limite
  return dia === undefined ? [] : lista.filter((x) => x.data_limite === dia).map((x) => x.id)
}
