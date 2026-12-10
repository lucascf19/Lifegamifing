// Datas sempre no fuso do aparelho. "dia" = YYYY-MM-DD local.

const pad = (n: number) => String(n).padStart(2, '0')

export function isoDia(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function deIsoDia(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function somaDias(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

/** Segunda-feira da semana de `d`. */
export function inicioSemana(d: Date = new Date()): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = (r.getDay() + 6) % 7 // seg = 0
  r.setDate(r.getDate() - dow)
  return r
}

export function hora(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`
}

export function horarioCurto(h: string | null): string {
  return h ? h.slice(0, 5) : ''
}

export const DIAS_CURTOS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
export const DIAS_NOMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function dataBonita(d: Date): string {
  return `${DIAS_NOMES[d.getDay()]}, ${d.getDate()} ${MESES[d.getMonth()]}`
}

export function minutosAte(d: Date | string, agora = new Date()): number {
  const x = typeof d === 'string' ? new Date(d) : d
  return Math.round((x.getTime() - agora.getTime()) / 60000)
}

export function textoTempo(min: number): string {
  if (min < 0) return 'agora'
  if (min < 60) return `em ${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h < 24) return m ? `em ${h}h${pad(m)}` : `em ${h}h`
  const dias = Math.floor(h / 24)
  return dias === 1 ? 'amanhã' : `em ${dias} dias`
}

/** A fonte pixelada não tem todas as letras acentuadas: tira acentos (mantém Ç).
 *  No tema claro a fonte é outra (tem acentos), então o texto fica como está. */
export function px(t: string): string {
  if (typeof document !== 'undefined' && document.documentElement.dataset.tema === 'claro') return t
  return t.replace(/[ÇçÁÀÂÃÉÊÍÓÔÕÚáàâãéêíóôõú]/g, (c) =>
    /[Çç]/.test(c) ? c : c.normalize('NFD').replace(/[̀-ͯ]/g, ''),
  )
}
