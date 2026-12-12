import { useEffect, useRef } from 'react'

const EVENTO = 'lifegaming-confete'
import { CONFETE } from '../tema/cores'
import { temaAtual } from '../tema/tema'
import { vibrar, vibrarPadrao } from '../lib/vibrar'

/** Dispara a chuva de confete (de qualquer lugar do app). */
export function soltarConfete(forte = false) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { forte } }))
}

interface Peca { x: number; y: number; vx: number; vy: number; r: number; vr: number; t: number; cor: string; forma: number; txt: string; vida: number }

/** Canvas por cima de tudo, sem bloquear toques. */
export function Confete() {
  const ref = useRef<HTMLCanvasElement>(null)
  const pecas = useRef<Peca[]>([])
  const raf = useRef<number>(0)

  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const dpr = window.devicePixelRatio || 1

    const tamanho = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr }
    tamanho()
    addEventListener('resize', tamanho)

    const passo = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, innerWidth, innerHeight)
      pecas.current = pecas.current.filter((p) => p.vida > 0 && p.y < innerHeight + 30)
      for (const p of pecas.current) {
        p.vy += 0.18; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vida -= 1
        ctx.save()
        ctx.globalAlpha = Math.min(1, p.vida / 30)
        ctx.translate(p.x, p.y); ctx.rotate(p.r)
        ctx.fillStyle = p.cor
        if (p.forma < 0) { ctx.fillRect(-p.t / 2, -p.t / 4, p.t, p.t / 2) }
        else { ctx.font = `${p.t * 1.6}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.txt, 0, 0) }
        ctx.restore()
      }
      if (pecas.current.length) raf.current = requestAnimationFrame(passo)
      else ctx.clearRect(0, 0, innerWidth, innerHeight)
    }

    const soltar = (e: Event) => {
      const forte = (e as CustomEvent).detail?.forte
      const n = forte ? 160 : 90
      const vazio = pecas.current.length === 0
      const { cores: CORES, formas: FORMAS } = CONFETE[temaAtual()] ?? CONFETE.escuro
      for (let i = 0; i < n; i++) {
        const lado = i % 2 ? 1 : -1
        pecas.current.push({
          x: lado < 0 ? -10 : innerWidth + 10, y: innerHeight * (0.55 + Math.random() * 0.25),
          vx: -lado * (4 + Math.random() * 7), vy: -(8 + Math.random() * 9),
          r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, t: 7 + Math.random() * 7,
          cor: CORES[i % CORES.length], forma: Math.random() < 0.25 ? Math.floor(Math.random() * FORMAS.length) : -1, txt: '',
          vida: 140 + Math.random() * 60,
        })
        const ult = pecas.current[pecas.current.length - 1]
        if (ult.forma >= 0) ult.txt = FORMAS[ult.forma]
      }
      if (forte) vibrarPadrao([30, 40, 60]); else vibrar('leve')
      if (vazio) raf.current = requestAnimationFrame(passo)
    }
    addEventListener(EVENTO, soltar)
    return () => { removeEventListener(EVENTO, soltar); removeEventListener('resize', tamanho); cancelAnimationFrame(raf.current) }
  }, [])

  return <canvas ref={ref} className="confete" aria-hidden />
}
