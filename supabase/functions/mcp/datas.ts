// Datas no fuso do usuário (o app inteiro trabalha no horário de Brasília).
export const FUSO = 'America/Sao_Paulo'

/** "YYYY-MM-DD" de hoje (ou de um instante) no fuso de Brasília. */
export function diaEm(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** "HH:MM" de um instante no fuso de Brasília. */
export function horaEm(d: Date): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
}

/** Dia da semana (0 = domingo … 6 = sábado) de um "YYYY-MM-DD". */
export function diaDaSemana(dia: string): number {
  const [y, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** Soma dias a um "YYYY-MM-DD". */
export function somarDias(dia: string, n: number): string {
  const [y, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** Diferença em dias (b − a). */
function diasEntre(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

/** Último dia do mês de um "YYYY-MM-DD". */
function ultimoDoMes(dia: string): number {
  const [y, m] = dia.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/**
 * Instante (ISO) de um dia + hora no horário de Brasília.
 * Brasília não tem horário de verão desde 2019, então o deslocamento é sempre −03:00.
 */
export function instante(dia: string, hora: string): string {
  return new Date(`${dia}T${hora.slice(0, 5)}:00-03:00`).toISOString()
}

/** Mesma regra de public.ocorre_em (eventos e tarefas que repetem). */
export function ocorreEm(repete: string | null, dias: number[], inicio: string, dia: string): boolean {
  if (dia < inicio) return false
  if (!repete) return dia === inicio
  const dd = diasEntre(inicio, dia)
  if (repete === 'semanal') return dd % 7 === 0
  if (repete === 'quinzenal') return dd % 14 === 0
  if (repete === 'mensal') return Number(dia.slice(8)) === Math.min(Number(inicio.slice(8)), ultimoDoMes(dia))
  if (repete === 'dias') return dias.includes(diaDaSemana(dia))
  return false
}

/** Mesma regra de lembreteEm (src/lib/agenda.ts): 29/02 vira 28/02 nos anos sem 29; dia 31 vira o último do mês. */
export function lembreteOcorreEm(repete: string | null, inicio: string, dia: string): boolean {
  if (dia < inicio) return false
  if (!repete) return dia === inicio
  if (repete === 'semanal') return diasEntre(inicio, dia) % 7 === 0
  const diaCerto = Math.min(Number(inicio.slice(8)), ultimoDoMes(dia))
  if (repete === 'mensal') return Number(dia.slice(8)) === diaCerto
  if (repete === 'anual') return dia.slice(5, 7) === inicio.slice(5, 7) && Number(dia.slice(8)) === diaCerto
  return false
}
