// v18: regras das Notas (estilo Keep) que não dependem de tela nem de banco.
import type { Nota, NotaItem } from './types'

/** Cores das notas (null = sem cor). Ficam como faixa e fundo clarinho, nos dois temas. */
export const CORES_NOTA: { cor: string | null; nome: string }[] = [
  { cor: null, nome: 'Sem cor' },
  { cor: '#f28b82', nome: 'Vermelho' },
  { cor: '#fbbc04', nome: 'Laranja' },
  { cor: '#fff475', nome: 'Amarelo' },
  { cor: '#ccff90', nome: 'Verde' },
  { cor: '#a7ffeb', nome: 'Turquesa' },
  { cor: '#aecbfa', nome: 'Azul' },
  { cor: '#d7aefb', nome: 'Roxo' },
  { cor: '#fdcfe8', nome: 'Rosa' },
]

/** Minúsculas e sem acento, para a busca achar "cafe" em "Café". */
export const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Fixadas primeiro; dentro de cada grupo, a mexida mais recente primeiro. */
export function ordenarNotas(notas: Nota[]): Nota[] {
  return [...notas].sort((a, b) => Number(b.fixada) - Number(a.fixada) || b.updated_at.localeCompare(a.updated_at))
}

/** Notas da vista (ativas ou arquivadas) que batem com a busca (título, texto ou itens). */
export function filtrarNotas(notas: Nota[], busca: string, arquivadas = false): Nota[] {
  const termo = normal(busca.trim())
  return ordenarNotas(notas.filter((n) => n.arquivada === arquivadas && (!termo || normal(textoDaNota(n)).includes(termo))))
}

/** Tudo que está escrito na nota, numa string só (busca e conector). */
export function textoDaNota(n: Nota): string {
  return [n.titulo, n.texto, ...n.itens.map((i) => i.texto)].filter(Boolean).join('\n')
}

/** Itens a fazer na ordem; os marcados descem, também na ordem. */
export function itensOrdenados(itens: NotaItem[]): NotaItem[] {
  const porOrdem = [...itens].sort((a, b) => a.ordem - b.ordem)
  return [...porOrdem.filter((i) => !i.feito), ...porOrdem.filter((i) => i.feito)]
}

/** Próximo número de ordem (no fim da lista). */
export const proximaOrdem = (itens: NotaItem[]) => (itens.length ? Math.max(...itens.map((i) => i.ordem)) + 1 : 0)

const MARCA = /^\s*(?:[-*•]\s*)?(?:\[( |x|X)\]\s*)?/

/** Texto → itens de lista: uma linha por item. Entende "- ", "• ", "[ ]" e "[x]". */
export function textoParaItens(texto: string): { texto: string; feito: boolean }[] {
  return texto.split(/\r?\n/).map((linha) => {
    const m = linha.match(MARCA)
    const feito = !!m?.[1] && m[1].toLowerCase() === 'x'
    return { texto: linha.slice(m?.[0].length ?? 0).trim().slice(0, 500), feito }
  }).filter((i) => i.texto)
}

/** Itens → texto (ao trocar de lista para texto livre). Marcados ficam com [x]. */
export function itensParaTexto(itens: NotaItem[]): string {
  return [...itens].sort((a, b) => a.ordem - b.ordem).map((i) => (i.feito ? '[x] ' : '') + i.texto).join('\n')
}

/** Nome que aparece da nota (título ou começo do conteúdo). */
export function nomeDaNota(n: Pick<Nota, 'titulo' | 'texto' | 'itens'>): string {
  const t = n.titulo.trim() || n.texto.trim().split(/\r?\n/)[0] || n.itens[0]?.texto || ''
  return t.length > 60 ? t.slice(0, 59) + '…' : t || 'Nota sem título'
}

/** A nota está vazia (sem título, texto nem itens)? Nota vazia é descartada ao fechar, como no Keep. */
export const notaVazia = (n: Pick<Nota, 'titulo' | 'texto' | 'itens'>) => !n.titulo.trim() && !n.texto.trim() && !n.itens.length
