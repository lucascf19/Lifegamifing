// Personagens do tema claro: bichinhos fofos, desenhados aqui com formas simples (originais).
// viewBox 100x100; contorno marrom suave em vez de preto, bochechas rosadas.

import type { Emocao } from '../lib/sono'
import { Boca, Bochechas, Olhos, Suor } from './Rosto'

const CONTORNO = '#6b4a3a'

export function Cachorrinho({ emocao = 'bem' }: { emocao?: Emocao }) {
  return (
    <g stroke={CONTORNO} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* corpinho e patas */}
      <ellipse cx={50} cy={84} rx={23} ry={13} fill="#f6d7b0" />
      <ellipse cx={39} cy={94} rx={7} ry={4.5} fill="#fbe6cc" />
      <ellipse cx={61} cy={94} rx={7} ry={4.5} fill="#fbe6cc" />
      {/* orelhas caídas */}
      <ellipse cx={23} cy={46} rx={10} ry={19} fill="#a8703f" transform="rotate(18 23 46)" />
      <ellipse cx={77} cy={46} rx={10} ry={19} fill="#a8703f" transform="rotate(-18 77 46)" />
      {/* cabeça */}
      <circle cx={50} cy={48} r={29} fill="#f6d7b0" />
      {/* manchinha no olho */}
      <ellipse cx={62} cy={46} rx={10} ry={9.5} fill="#e9b886" stroke="none" />
      {/* coleira */}
      <path d="M31 73 Q50 82 69 73" fill="none" stroke="#ff8fab" strokeWidth={5} />
      <circle cx={50} cy={80} r={4} fill="#ffd25c" />
      <g stroke="none"><Olhos y={49} emocao={emocao} /></g>
      {/* focinho */}
      <ellipse cx={50} cy={60} rx={5.6} ry={4} fill="#3a2a24" stroke="none" />
      {emocao === 'bem' ? (
        <>
          <path d="M43 64 Q46.5 68 50 64.5 Q53.5 68 57 64" fill="none" strokeWidth={2} />
          <path d="M48 66.5 Q50 72 52 66.5" fill="#ff8fab" strokeWidth={1.4} />
        </>
      ) : <Boca y={64} emocao={emocao} />}
      {emocao !== 'exausto' && emocao !== 'cabeca' && <g stroke="none"><Bochechas y={60} dx={21} /></g>}
      {emocao === 'corpo' && <Suor x={76} y={28} />}
    </g>
  )
}

export function Gatinho({ emocao = 'bem' }: { emocao?: Emocao }) {
  return (
    <g stroke={CONTORNO} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* rabinho e corpinho */}
      <path d="M72 86 Q92 82 86 64" fill="none" stroke="#f2a65f" strokeWidth={7} />
      <path d="M72 86 Q92 82 86 64" fill="none" stroke={CONTORNO} strokeWidth={1.2} opacity={0.35} />
      <ellipse cx={50} cy={84} rx={22} ry={13} fill="#f7c08a" />
      <ellipse cx={40} cy={94} rx={6.5} ry={4.3} fill="#fde2c4" />
      <ellipse cx={60} cy={94} rx={6.5} ry={4.3} fill="#fde2c4" />
      {/* orelhas */}
      <path d="M22 38 L27 10 L46 26 Z" fill="#f7c08a" />
      <path d="M78 38 L73 10 L54 26 Z" fill="#f7c08a" />
      <path d="M27 31 L29.5 17 L39 25 Z" fill="#ffb5c8" stroke="none" />
      <path d="M73 31 L70.5 17 L61 25 Z" fill="#ffb5c8" stroke="none" />
      {/* cabeça */}
      <ellipse cx={50} cy={50} rx={30} ry={27} fill="#f7c08a" />
      {/* listrinhas */}
      <g stroke="#e08a45" strokeWidth={2.6}>
        <path d="M44 25 L45 32" /><path d="M50 24 L50 32" /><path d="M56 25 L55 32" />
      </g>
      {/* lacinho */}
      <path d="M62 22 L70 18 L70 28 Z M62 22 L54 18 L54 28 Z" fill="#ff8fab" strokeWidth={1.6} />
      <circle cx={62} cy={23} r={2.4} fill="#ff6f96" strokeWidth={1.2} />
      <g stroke="none"><Olhos y={51} dx={12} r={5.6} emocao={emocao} /></g>
      {/* narizinho e boquinha "w" */}
      <path d="M47 58 L53 58 L50 61.5 Z" fill="#ff8fab" strokeWidth={1.4} />
      {emocao === 'bem'
        ? <path d="M44 63 Q47 67 50 63 Q53 67 56 63" fill="none" strokeWidth={2} />
        : <Boca y={63} emocao={emocao} />}
      {/* bigodes */}
      <g strokeWidth={1.4} opacity={0.7}>
        <path d="M30 58 L16 55" /><path d="M30 62 L16 64" />
        <path d="M70 58 L84 55" /><path d="M70 62 L84 64" />
      </g>
      {emocao !== 'exausto' && emocao !== 'cabeca' && <g stroke="none"><Bochechas y={62} dx={20} /></g>}
      {emocao === 'corpo' && <Suor x={80} y={34} />}
    </g>
  )
}

export const BICHOS: Record<string, (p: { emocao?: Emocao }) => JSX.Element> = { cachorrinho: Cachorrinho, gatinho: Gatinho }

export function Bicho({ id, tamanho = 96, pulando = false, emocao }: { id: string; tamanho?: number; pulando?: boolean; emocao?: Emocao }) {
  const Desenho = BICHOS[id] ?? Cachorrinho
  return (
    <svg className={pulando ? 'sprite bicho pulando' : 'sprite bicho'} viewBox="0 0 100 100" width={tamanho} height={tamanho} aria-hidden>
      <Desenho emocao={emocao} />
    </svg>
  )
}
