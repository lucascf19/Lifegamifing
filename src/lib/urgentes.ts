// Tarefas urgentes: vão para o topo do Início (e para o topo do ver_dia no conector).
// Regra: não concluída, prioridade Alta (1) ou peso Crítico (4), e atrasada ou vencendo hoje.
// O conector tem uma cópia (supabase/functions/mcp/urgentes_regras.ts); o teste urgentesConector.test.ts
// quebra se as duas divergirem.

export interface TarefaUrgencia {
  data_limite: string | null
  hora: string | null
  prioridade: number
  peso: number
  titulo: string
  concluida_em: string | null
}

// --- fim dos tipos ---
export function ehUrgente(t: TarefaUrgencia, hoje: string): boolean {
  if (t.concluida_em || !t.data_limite || t.data_limite > hoje) return false
  return t.prioridade === 1 || t.peso === 4
}

/** Urgentes em ordem: atrasadas primeiro (a mais antiga antes), depois as de hoje por hora; no empate, Crítico antes. */
export function tarefasUrgentes<T extends TarefaUrgencia>(tarefas: T[], hoje: string): T[] {
  return tarefas.filter((t) => ehUrgente(t, hoje)).sort((a, b) =>
    a.data_limite!.localeCompare(b.data_limite!)
    || (a.hora ?? '99').localeCompare(b.hora ?? '99')
    || b.peso - a.peso
    || a.prioridade - b.prioridade
    || a.titulo.localeCompare(b.titulo))
}
