// Cores usadas pelo código (não pelo CSS). As do CSS ficam nas fichas de src/tema/*.css.

/** Cores das categorias no calendário (barrinhas da grade e widgets). Iguais em todos os temas,
 *  porque os widgets e o hábito de reconhecer "azul = meu evento" não devem mudar com a máscara. */
export const COR_EVENTO = '#3b8bd8'
export const COR_PARCEIRO = '#d81b60'
export const COR_TAREFA = '#c99a00'
export const COR_LEMBRETE = '#8e44ad'

/** Confete ao concluir algo: cores e formas por tema. */
export const CONFETE: Record<string, { cores: string[]; formas: string[] }> = {
  escuro: { cores: ['#ffd21f', '#ffe066', '#1a1a1a', '#ff5c5c', '#4dabf7', '#51cf66', '#ffffff'], formas: ['★', '✦', '♥'] },
  claro: { cores: ['#ffb5c8', '#ffd6e2', '#bde0fe', '#cdb4db', '#ffe5a3', '#b9f3d0', '#ff8fab'], formas: ['🐾', '♥', '✿', '★'] },
  alien: { cores: ['#39ff8f', '#9fffc9', '#4db8ff', '#c08bff', '#e8fbf3', '#1fbf68'], formas: ['★', '✦', '👽', '🛸'] },
}
