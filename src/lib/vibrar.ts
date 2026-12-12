// Vibração: no app Android usa o plugin Haptics (que traz a permissão VIBRATE);
// no navegador, tenta navigator.vibrate. Nunca quebra se o aparelho não vibrar.
import { Capacitor } from '@capacitor/core'
import { Haptics } from '@capacitor/haptics'

const nativo = Capacitor.isNativePlatform()
const web = (p: number | number[]) => { try { navigator.vibrate?.(p) } catch { /* sem vibração */ } }

/** Toque curto: 'leve' (passar por uma posição), 'media' (pegar), 'forte' (conquista). */
export function vibrar(tipo: 'leve' | 'media' | 'forte' = 'media') {
  const ms = tipo === 'leve' ? 20 : tipo === 'media' ? 35 : 70
  if (!nativo) return web(ms)
  // Haptics.vibrate (duração simples) e não Haptics.impact: em alguns aparelhos o "impacto"
  // (onda com intensidade definida) não vibra, e a duração simples vibra (visto no celular do usuário).
  Haptics.vibrate({ duration: ms }).catch(() => {})
}

/** Sequência (ms vibrando, pausa, vibrando…), como navigator.vibrate. */
export function vibrarPadrao(p: number[]) {
  if (!nativo) return web(p)
  let t = 0
  p.forEach((ms, i) => { if (i % 2 === 0) setTimeout(() => Haptics.vibrate({ duration: ms }).catch(() => {}), t); t += ms })
}
