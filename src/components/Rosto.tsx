// Partes do rosto comuns a todos os personagens (bichinhos e heróis), com as emoções do Modo RPG.
// Coordenadas no viewBox 100x100; o rosto é centrado em x = cx (padrão 50).
import type { Emocao } from '../lib/sono'

export function Olhos({ y = 50, dx = 11, r = 5.2, emocao = 'bem', cx = 50, cor = '#1a1a1a' }: { y?: number; dx?: number; r?: number; emocao?: Emocao; cx?: number; cor?: string }) {
  const lados = [cx - dx, cx + dx]
  const traco = { fill: 'none', stroke: cor, strokeWidth: 2.6, strokeLinecap: 'round' as const }
  if (emocao === 'radiante')
    return <g>{lados.map((x) => <path key={x} d={`M${x - r} ${y + 2} Q${x} ${y - r - 2} ${x + r} ${y + 2}`} {...traco} />)}</g>
  if (emocao === 'exausto' || emocao === 'sono')
    return <g>{lados.map((x) => <path key={x} d={emocao === 'sono' ? `M${x - r} ${y + 1} Q${x} ${y - 2} ${x + r} ${y + 1}` : `M${x - r} ${y} Q${x} ${y + r * 0.8} ${x + r} ${y}`} {...traco} />)}</g>
  if (emocao === 'cabeca')
    return (
      <g>{lados.map((x) => (
        <g key={x}>
          <circle cx={x} cy={y} r={r} fill="none" stroke="#7b4fd8" strokeWidth={1.8} />
          <path d={`M${x} ${y} m-2 0 a2 2 0 1 1 2 2`} fill="none" stroke="#7b4fd8" strokeWidth={1.6} strokeLinecap="round" />
        </g>
      ))}</g>
    )
  if (emocao === 'corpo')
    return (
      <g>{lados.map((x) => (
        <g key={x}>
          <path d={`M${x - r} ${y} A${r} ${r} 0 0 0 ${x + r} ${y} Z`} fill={cor} />
          <path d={`M${x - r - 0.8} ${y - 0.3} L${x + r + 0.8} ${y - 0.3}`} {...traco} strokeWidth={2.2} />
        </g>
      ))}</g>
    )
  return (
    <g>
      {lados.map((x) => <circle key={x} cx={x} cy={y} r={r} fill={cor} />)}
      {lados.map((x) => <circle key={`b${x}`} cx={x + r * 0.35} cy={y - r * 0.36} r={r * 0.33} fill="#fff" />)}
    </g>
  )
}

export function Bochechas({ y = 61, dx = 20 }: { y?: number; dx?: number }) {
  return (
    <g fill="#ff9fb8" opacity={0.75}>
      <ellipse cx={50 - dx} cy={y} rx={5.5} ry={3.4} />
      <ellipse cx={50 + dx} cy={y} rx={5.5} ry={3.4} />
    </g>
  )
}

/** Boquinha conforme a emoção (os bichinhos usam a sua própria no 'bem'). */
export function Boca({ y, emocao }: { y: number; emocao: Emocao }) {
  const t = { fill: 'none', strokeWidth: 2.2 }
  if (emocao === 'bem') return <path d={`M44 ${y + 1} Q50 ${y + 6} 56 ${y + 1}`} {...t} />
  if (emocao === 'radiante') return <path d={`M42 ${y} Q50 ${y + 11} 58 ${y} Z`} fill="#ff6f8f" strokeWidth={2} />
  if (emocao === 'corpo') return <path d={`M44 ${y + 3} L56 ${y + 3}`} {...t} />
  if (emocao === 'cabeca') return <path d={`M42 ${y + 3} q2 -3 4 0 t4 0 t4 0 t4 0`} {...t} />
  if (emocao === 'exausto') return <path d={`M44 ${y + 5} Q50 ${y} 56 ${y + 5}`} {...t} />
  return <ellipse cx={50} cy={y + 4} rx={4.5} ry={5.5} fill="#7a2c3a" strokeWidth={2} />
}

/** Gotinha de suor (corpo cansado). */
export const Suor = ({ x, y }: { x: number; y: number }) => (
  <path d={`M${x} ${y} Q${x + 5} ${y + 8} ${x} ${y + 10} Q${x - 5} ${y + 8} ${x} ${y} Z`} fill="#7cc8ff" strokeWidth={1.4} />
)

