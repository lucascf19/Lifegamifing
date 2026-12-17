// Qual máscara visual está ligada. O tema é só visual: não muda pontos, textos nem regras.
// Aplicar = pôr data-tema="..." no <html>; as fichas de src/tema/<tema>.css fazem o resto.

export type Tema = 'escuro' | 'claro' | 'alien'

export const TEMAS: { id: Tema; nome: string; desc: string; amostra: string[] }[] = [
  { id: 'escuro', nome: 'Escuro · RPG 8 bits', desc: 'O clássico: preto e amarelo, letras de videogame.', amostra: ['#121212', '#ffd400', '#fffdf2'] },
  { id: 'claro', nome: 'Claro · fofinho', desc: 'Tons pastel, cantos redondos e bichinhos.', amostra: ['#fff4ec', '#ffb5c8', '#ffffff'] },
  { id: 'alien', nome: 'Alienígena', desc: 'Azul-petróleo escuro, verde neon e alienzinhos.', amostra: ['#071a24', '#39ff8f', '#0f2f3c'] },
]

const CHAVE = 'tema'
const COR_BARRA: Record<Tema, string> = { escuro: '#111111', claro: '#fff4ec', alien: '#071a24' }

export const ehTema = (x: unknown): x is Tema => x === 'escuro' || x === 'claro' || x === 'alien'

/** Tema guardado neste aparelho (vale já na abertura, antes de carregar a conta). */
export function temaGuardado(): Tema {
  try { const t = localStorage.getItem(CHAVE); return ehTema(t) ? t : 'escuro' } catch { return 'escuro' }
}

export function temaAtual(): Tema {
  const t = document.documentElement.dataset.tema
  return ehTema(t) ? t : 'escuro'
}

export function aplicarTema(t: Tema) {
  const html = document.documentElement
  if (html.dataset.tema === t) return
  html.dataset.tema = t
  try { localStorage.setItem(CHAVE, t) } catch { /* sem armazenamento: só não lembra */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COR_BARRA[t])
}
