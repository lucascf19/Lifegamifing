import { useEffect, useRef, useState } from 'react'
import { CONFETE } from '../tema/cores'
import { temaAtual } from '../tema/tema'
import type { PeriodoRecompensa } from '../lib/types'
import { vibrarPadrao } from '../lib/vibrar'

// A grande festa de recompensa conquistada: tela cheia, fogos de artifício, troféu.
// Bem diferente do confete de concluir uma tarefa.

const EVENTO = 'lifegaming-festa'

export function soltarFesta(titulo: string, periodo: PeriodoRecompensa) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { titulo, periodo } }))
}

interface Faisca { x: number; y: number; vx: number; vy: number; cor: string; vida: number; max: number; t: number }
interface Foguete { x: number; y: number; vy: number; alvo: number; cor: string }

export function Festa() {
  const [festa, setFesta] = useState<{ titulo: string; periodo: PeriodoRecompensa } | null>(null)
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const abrir = (e: Event) => setFesta((e as CustomEvent).detail)
    addEventListener(EVENTO, abrir)
    return () => removeEventListener(EVENTO, abrir)
  }, [])

  useEffect(() => {
    if (!festa) return
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const dpr = window.devicePixelRatio || 1
    const tamanho = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr }
    tamanho()
    addEventListener('resize', tamanho)
    const { cores } = CONFETE[temaAtual()] ?? CONFETE.escuro
    const vivas = cores.filter((c) => c !== '#1a1a1a')
    const faiscas: Faisca[] = []
    const foguetes: Foguete[] = []
    let quadro = 0
    let raf = 0

    const lancar = () => foguetes.push({
      x: innerWidth * (0.15 + Math.random() * 0.7), y: innerHeight + 10,
      vy: -(9 + Math.random() * 4), alvo: innerHeight * (0.12 + Math.random() * 0.3),
      cor: vivas[Math.floor(Math.random() * vivas.length)],
    })
    const estourar = (f: Foguete) => {
      const n = 70
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, v = 2.5 + Math.random() * 3.5
        faiscas.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, cor: Math.random() < 0.8 ? f.cor : '#ffffff', vida: 70 + Math.random() * 30, max: 100, t: 2 + Math.random() * 2 })
      }
    }

    const passo = () => {
      quadro++
      // Uns 4 segundos de fogos: 3 de cara, depois um a cada ~0,4 s.
      if (quadro === 1) { lancar(); lancar(); lancar() }
      else if (quadro < 240 && quadro % 24 === 0) lancar()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, innerWidth, innerHeight)
      for (let i = foguetes.length - 1; i >= 0; i--) {
        const f = foguetes[i]
        f.y += f.vy; f.vy += 0.12
        ctx.fillStyle = f.cor
        ctx.fillRect(f.x - 2, f.y - 2, 4, 8)
        if (f.y <= f.alvo || f.vy >= 0) { estourar(f); foguetes.splice(i, 1) }
      }
      for (let i = faiscas.length - 1; i >= 0; i--) {
        const p = faiscas[i]
        p.vy += 0.05; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.vida -= 1
        if (p.vida <= 0) { faiscas.splice(i, 1); continue }
        ctx.globalAlpha = Math.min(1, p.vida / 40)
        ctx.fillStyle = p.cor
        ctx.fillRect(p.x, p.y, p.t, p.t)
      }
      ctx.globalAlpha = 1
      if (foguetes.length || faiscas.length || quadro < 240) raf = requestAnimationFrame(passo)
    }
    raf = requestAnimationFrame(passo)
    vibrarPadrao([60, 60, 60, 60, 200])
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', tamanho) }
  }, [festa])

  if (!festa) return null
  return (
    <div className="festa" role="dialog" aria-label="Recompensa conquistada">
      <canvas ref={ref} className="festa-fogos" aria-hidden />
      <div className="festa-cartao">
        <div className="festa-trofeu" aria-hidden>🏆</div>
        <p className="festa-titulo">CONQUISTA DESBLOQUEADA!</p>
        <p className="festa-sub">{festa.periodo === 'semana' ? 'Recompensa da semana' : 'Recompensa do mês'}</p>
        <p className="festa-premio">🎁 {festa.titulo}</p>
        <p className="festa-sub">Você mereceu. Aproveite sem culpa!</p>
        <button className="btn btn-principal" onClick={() => setFesta(null)}>🎉 APROVEITAR</button>
      </div>
    </div>
  )
}
