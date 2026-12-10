import type { NivelAjuda, RotinaFixa } from './types'
import { ROTINAS } from './game'

/**
 * Nível de ajuda com o TDAH: decide quais hábitos básicos (rotinas fixas) o app
 * monta para a pessoa. Não mexe em pontos nem em notificações.
 */
export const NIVEIS_AJUDA: { id: NivelAjuda; nome: string; desc: string }[] = [
  { id: 'leve', nome: 'Leve', desc: 'Você já cuida do básico sozinho. O app não monta hábitos: só o que você criar.' },
  { id: 'moderado', nome: 'Moderado', desc: 'O app monta o essencial: água, refeições e sono.' },
  { id: 'intenso', nome: 'Intenso', desc: 'O app monta tudo: água, refeições, sono, remédios, higiene (banho e dentes), movimento, casa e foco.' },
]

/** Rotinas fixas que cada nível deixa ligadas. */
export const ROTINAS_DO_NIVEL: Record<NivelAjuda, RotinaFixa[]> = {
  leve: [],
  moderado: ['agua', 'refeicao', 'sono'],
  intenso: ROTINAS.map((r) => r.id),
}

/** O que muda ao ir para `nivel`, partindo das rotinas desligadas hoje. */
export function mudancasDoNivel(nivel: NivelAjuda, desligadas: readonly RotinaFixa[]) {
  const alvo = new Set(ROTINAS_DO_NIVEL[nivel])
  const off = new Set(desligadas)
  return {
    ligar: ROTINAS.filter((r) => alvo.has(r.id) && off.has(r.id)).map((r) => r.id),
    desligar: ROTINAS.filter((r) => !alvo.has(r.id) && !off.has(r.id)).map((r) => r.id),
  }
}

/** Aplica as mudanças escolhidas (só as marcadas) e devolve a nova lista de desligadas. */
export function aplicarMudancas(desligadas: readonly RotinaFixa[], ligar: readonly RotinaFixa[], desligar: readonly RotinaFixa[]): RotinaFixa[] {
  const off = new Set(desligadas)
  for (const r of ligar) off.delete(r)
  for (const r of desligar) off.add(r)
  return ROTINAS.map((r) => r.id).filter((id) => off.has(id))
}

/** Para uma conta nova: tudo o que o nível não monta começa desligado. */
export const desligadasDoNivel = (nivel: NivelAjuda): RotinaFixa[] =>
  ROTINAS.map((r) => r.id).filter((id) => !ROTINAS_DO_NIVEL[nivel].includes(id))
