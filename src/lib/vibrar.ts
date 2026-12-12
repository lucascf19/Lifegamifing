// Vibração: no app Android usa o plugin Haptics (que traz a permissão VIBRATE);
// no navegador, tenta navigator.vibrate. Nunca quebra se o aparelho não vibrar.
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

const nativo = Capacitor.isNativePlatform()
const web = (p: number | number[]) => { try { navigator.vibrate?.(p) } catch { /* sem vibração */ } }

/** Toque curto: 'leve' (passar por uma posição), 'media' (pegar), 'forte' (conquista). */
export function vibrar(tipo: 'leve' | 'media' | 'forte' = 'media') {
  if (!nativo) return web(tipo === 'leve' ? 10 : tipo === 'media' ? 25 : 45)
  const estilo = tipo === 'leve' ? ImpactStyle.Light : tipo === 'media' ? ImpactStyle.Medium : ImpactStyle.Heavy
  Haptics.impact({ style: estilo }).catch(() => {})
}

/** Sequência (ms vibrando, pausa, vibrando…), como navigator.vibrate. */
export function vibrarPadrao(p: number[]) {
  if (!nativo) return web(p)
  let t = 0
  p.forEach((ms, i) => { if (i % 2 === 0) setTimeout(() => Haptics.vibrate({ duration: ms }).catch(() => {}), t); t += ms })
}
