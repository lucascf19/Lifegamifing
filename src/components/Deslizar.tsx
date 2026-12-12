import { useRef, useState, type ReactNode, type PointerEvent as PE, type MouseEvent as ME } from 'react'

const LIMITE = 80

/** Linha de lista que, arrastada para o lado (qualquer direção), chama `aoDeslizar`. A rolagem vertical continua normal. */
export function LinhaDeslizar({ aoDeslizar, className = '', children }: { aoDeslizar: () => void; className?: string; children: ReactNode }) {
  const ini = useRef<{ x: number; y: number; id: number } | null>(null)
  const lado = useRef(false)
  const deslizou = useRef(false)
  const [dx, setDx] = useState(0)
  const down = (e: PE) => { ini.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; lado.current = false; deslizou.current = false }
  const move = (e: PE) => {
    const s = ini.current
    if (!s || s.id !== e.pointerId) return
    const x = e.clientX - s.x, y = e.clientY - s.y
    if (!lado.current) {
      if (Math.abs(y) > 12 && Math.abs(y) > Math.abs(x)) { ini.current = null; return } // é rolagem
      if (Math.abs(x) > 12) { lado.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
    }
    if (lado.current) setDx(Math.max(-140, Math.min(140, x)))
  }
  const up = () => {
    if (lado.current && Math.abs(dx) >= LIMITE) { deslizou.current = true; aoDeslizar() }
    if (lado.current) deslizou.current = true
    ini.current = null; lado.current = false; setDx(0)
  }
  // Depois de um deslize, o "click" que o navegador solta não deve abrir o item nem marcar.
  const clique = (e: ME) => { if (deslizou.current) { e.stopPropagation(); e.preventDefault(); deslizou.current = false } }
  return (
    <li className={`item item-deslizavel ${dx ? 'deslizando' : ''} ${className}`} style={dx ? { transform: `translateX(${dx}px)` } : undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={clique}>
      {Math.abs(dx) >= LIMITE && <span className="deslizar-dica" style={{ [dx > 0 ? 'right' : 'left']: '100%' }}>📅</span>}
      {children}
    </li>
  )
}
