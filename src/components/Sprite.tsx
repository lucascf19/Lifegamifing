// Heróis do tema escuro e do alienígena: desenhos originais em vetor (estilo RPG, cabeça grande),
// no mesmo viewBox 100x100 dos bichinhos, para as expressões do Modo RPG ficarem legíveis.
import type { Emocao } from '../lib/sono'
import { Boca, Bochechas, Olhos, Suor } from './Rosto'

const LINHA = '#2a1f2d'
const PELE = '#f4cda6'

type P = { emocao: Emocao }

/** Rosto completo: olhos, boca, bochechas e suor conforme a emoção. */
function Cara({ emocao, y, dx = 10, r = 4.6, boca, boch, suor, corOlho }: {
  emocao: Emocao; y: number; dx?: number; r?: number; boca: number; boch?: [number, number]; suor: [number, number]; corOlho?: string
}) {
  return (
    <>
      <g stroke="none"><Olhos y={y} dx={dx} r={r} emocao={emocao} cor={corOlho} /></g>
      <Boca y={boca} emocao={emocao} />
      {boch && emocao !== 'exausto' && emocao !== 'cabeca' && <g stroke="none"><Bochechas y={boch[0]} dx={boch[1]} /></g>}
      {emocao === 'corpo' && <Suor x={suor[0]} y={suor[1]} />}
    </>
  )
}

function Guerreiro({ emocao }: P) {
  return (
    <g stroke={LINHA} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* espada */}
      <path d="M82 30 L87 30 L87 74 L84.5 79 L82 74 Z" fill="#dfe6ee" />
      <rect x={77} y={74} width={15} height={4} rx={1.5} fill="#ffd400" />
      <rect x={82.5} y={78} width={4} height={10} rx={1.5} fill="#8a5a2b" />
      {/* corpo */}
      <path d="M28 97 L31 74 Q50 64 69 74 L72 97 Z" fill="#3b6fd8" />
      <rect x={30} y={84} width={40} height={5} fill="#ffd400" />
      <circle cx={30} cy={74} r={7.5} fill="#9aa3ad" />
      <circle cx={70} cy={74} r={7.5} fill="#9aa3ad" />
      {/* cabeça e elmo */}
      <circle cx={50} cy={46} r={25} fill={PELE} />
      <path d="M50 8 Q58 4 60 12 Q55 10 52 16 Z" fill="#d83b3b" />
      <path d="M23 50 L23 42 A27 27 0 0 1 77 42 L77 50 L70 50 L70 37 L30 37 L30 50 Z" fill="#9aa3ad" />
      <path d="M26 33 Q50 24 74 33 L74 38 Q50 30 26 38 Z" fill="#ffd400" />
      <Cara emocao={emocao} y={50} boca={59} boch={[58, 15]} suor={[78, 52]} />
    </g>
  )
}

function Mago({ emocao, cor = '#7b4fd8', escuro = '#5a35a8' }: P & { cor?: string; escuro?: string }) {
  return (
    <g stroke={LINHA} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* cajado */}
      <path d="M84 32 L84 97" stroke="#8a5a2b" strokeWidth={4.5} />
      <path d="M84 32 L84 97" stroke={LINHA} strokeWidth={1} opacity={0.4} />
      <circle cx={84} cy={27} r={7} fill="#ffd400" />
      <circle cx={82} cy={25} r={2} fill="#fff" stroke="none" />
      {/* manto */}
      <path d="M26 97 Q30 72 50 68 Q70 72 74 97 Z" fill={cor} />
      <path d="M50 70 L50 97" stroke={escuro} />
      <path d="M50 76 l2.2 4.5 5 .7 -3.6 3.5 .9 5 -4.5 -2.4 -4.5 2.4 .9 -5 -3.6 -3.5 5 -.7 Z" fill="#ffd400" strokeWidth={1.4} />
      {/* cabeça */}
      <circle cx={50} cy={50} r={23} fill={PELE} />
      <path d="M28 46 Q27 60 33 64 L34 46 Z M72 46 Q73 60 67 64 L66 46 Z" fill="#4a3426" />
      {/* chapéu */}
      <path d="M30 34 Q42 26 46 4 Q50 2 52 6 Q58 24 70 34 Z" fill={cor} />
      <ellipse cx={50} cy={35} rx={31} ry={6.5} fill={cor} />
      <path d="M33 31 Q50 36 67 31 L66 27 Q50 32 34 27 Z" fill="#ffd400" strokeWidth={1.6} />
      <Cara emocao={emocao} y={52} boca={61} boch={[60, 14]} suor={[76, 50]} />
    </g>
  )
}

function Explorador({ emocao }: P) {
  return (
    <g stroke={LINHA} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* mochila atrás */}
      <rect x={22} y={66} width={56} height={28} rx={9} fill="#8a5a2b" />
      {/* corpo */}
      <path d="M30 97 L32 74 Q50 66 68 74 L70 97 Z" fill="#3fae5a" />
      <path d="M44 70 L50 84 L56 70 Z" fill="#fff" strokeWidth={1.8} />
      <path d="M36 72 L40 97" stroke="#6b4423" strokeWidth={3.5} />
      {/* cabeça */}
      <circle cx={50} cy={47} r={24} fill={PELE} />
      <path d="M27 44 Q24 56 31 58 Q30 50 33 46 Z M73 44 Q76 56 69 58 Q70 50 67 46 Z" fill="#6b4423" />
      {/* boné */}
      <path d="M25 42 A25 23 0 0 1 75 42 Z" fill="#3fae5a" />
      <path d="M60 41 L88 43 Q88 48 76 47 L60 46 Z" fill="#2f8a46" />
      <circle cx={50} cy={31} r={4.5} fill="#ffd400" strokeWidth={1.6} />
      <Cara emocao={emocao} y={52} boca={61} boch={[60, 15]} suor={[76, 54]} />
    </g>
  )
}

function Alienzinho({ emocao }: P) {
  const L = '#145c39'
  return (
    <g stroke={L} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* antenas */}
      <path d="M38 22 Q32 12 28 6 M62 22 Q68 12 72 6" fill="none" />
      <circle cx={28} cy={6} r={4} fill="#ff4fd8" />
      <circle cx={72} cy={6} r={4} fill="#ff4fd8" />
      {/* corpinho */}
      <ellipse cx={50} cy={87} rx={19} ry={11} fill="#7b4fd8" />
      <rect x={34} y={84} width={32} height={4} fill="#ffd400" strokeWidth={1.6} />
      {/* cabeça */}
      <ellipse cx={50} cy={46} rx={33} ry={28} fill="#5be08f" />
      <ellipse cx={40} cy={28} rx={8} ry={4} fill="#9ff5c0" stroke="none" opacity={0.8} />
      <Cara emocao={emocao} y={47} dx={14} r={8} boca={58} boch={[60, 22]} suor={[82, 36]} corOlho="#111" />
    </g>
  )
}

function Disco({ emocao }: P) {
  return (
    <g stroke={LINHA} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round">
      {/* raio de luz */}
      <path d="M34 80 L18 100 L82 100 L66 80 Z" fill="#39ff8f" opacity={0.22} stroke="none" />
      {/* alien dentro da cúpula */}
      <path d="M41 30 L36 18 M59 30 L64 18" fill="none" stroke="#145c39" />
      <circle cx={36} cy={18} r={3} fill="#ff4fd8" stroke="#145c39" />
      <circle cx={64} cy={18} r={3} fill="#ff4fd8" stroke="#145c39" />
      <ellipse cx={50} cy={46} rx={21} ry={18} fill="#5be08f" stroke="#145c39" />
      <g stroke="#145c39"><Cara emocao={emocao} y={45} dx={8.5} r={4.4} boca={53} suor={[70, 32]} corOlho="#111" /></g>
      <path d="M20 64 A30 34 0 0 1 80 64 Z" fill="#9fefff" fillOpacity={0.15} strokeOpacity={0.6} />
      {/* disco */}
      <ellipse cx={50} cy={72} rx={46} ry={12} fill="#9aa3ad" />
      <ellipse cx={50} cy={66} rx={32} ry={5} fill="#c3cad2" />
      <ellipse cx={50} cy={80} rx={24} ry={4.5} fill="#5b6b78" />
      {[16, 33, 50, 67, 84].map((x, i) => <circle key={x} cx={x} cy={73} r={3} fill={i % 2 ? '#ff4fd8' : '#ffd400'} strokeWidth={1.4} />)}
    </g>
  )
}

function Andarilho({ emocao }: P) {
  return (
    <g stroke={LINHA} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* bastão */}
      <path d="M16 30 Q12 34 15 38 L18 97" stroke="#8a5a2b" strokeWidth={4.5} fill="none" />
      <circle cx={17} cy={58} r={3} fill="#3fae5a" strokeWidth={1.4} />
      {/* capa */}
      <path d="M24 97 Q26 70 50 66 Q74 70 76 97 Z" fill="#9c6b3f" />
      <path d="M40 68 L50 80 L60 68" fill="none" stroke="#6b4423" />
      <circle cx={50} cy={80} r={3} fill="#ffd400" strokeWidth={1.4} />
      {/* capuz atrás e cabeça */}
      <path d="M22 54 Q20 22 50 18 Q80 22 78 54 Q72 70 50 72 Q28 70 22 54 Z" fill="#6b4423" />
      <circle cx={50} cy={49} r={22} fill={PELE} />
      <path d="M28 42 Q34 26 50 25 Q66 26 72 42 Q62 34 50 34 Q38 34 28 42 Z" fill="#6b4423" />
      <Cara emocao={emocao} y={51} boca={60} boch={[59, 14]} suor={[74, 50]} />
    </g>
  )
}

function Organizador({ emocao }: P) {
  return (
    <g stroke={LINHA} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* corpo (túnica) */}
      <path d="M28 97 L31 74 Q50 65 69 74 L72 97 Z" fill="#2fa3a3" />
      <path d="M50 70 L50 97" stroke="#1f7a7a" />
      {/* prancheta */}
      <rect x={60} y={72} width={24} height={26} rx={2.5} fill="#c99a5b" />
      <rect x={64} y={77} width={16} height={18} fill="#fff" strokeWidth={1.6} />
      <path d="M66 82 h12 M66 86 h12 M66 90 h8" strokeWidth={1.4} />
      <rect x={68} y={70} width={8} height={4} rx={1} fill="#9aa3ad" strokeWidth={1.4} />
      {/* cabeça e cabelo */}
      <circle cx={50} cy={46} r={24} fill={PELE} />
      <path d="M26 44 Q24 20 50 20 Q76 20 74 44 Q70 30 58 30 Q52 36 40 32 Q30 34 26 44 Z" fill="#2a1f2d" />
      {/* óculos */}
      <g fill="none" strokeWidth={1.8}>
        <circle cx={40} cy={50} r={7.5} />
        <circle cx={60} cy={50} r={7.5} />
        <path d="M47.5 50 L52.5 50" />
      </g>
      <Cara emocao={emocao} y={50} r={3.8} boca={61} boch={[60, 16]} suor={[76, 50]} />
    </g>
  )
}

function Bardo({ emocao }: P) {
  return (
    <g stroke={LINHA} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* corpo */}
      <path d="M28 97 L31 74 Q50 65 69 74 L72 97 Z" fill="#e0679a" />
      <path d="M31 80 L69 80" stroke="#ffd400" strokeWidth={3} />
      {/* alaúde */}
      <path d="M72 62 L88 46" stroke="#8a5a2b" strokeWidth={4} />
      <rect x={85} y={40} width={8} height={6} rx={1.5} fill="#6b4423" transform="rotate(-45 89 43)" />
      <ellipse cx={66} cy={82} rx={13} ry={11} fill="#d9a05b" transform="rotate(-45 66 82)" />
      <circle cx={66} cy={82} r={3} fill="#6b4423" strokeWidth={1.4} />
      {/* cabeça e cabelo */}
      <circle cx={50} cy={48} r={23} fill={PELE} />
      <path d="M27 48 Q25 62 32 66 Q31 54 34 48 Z M73 48 Q75 62 68 66 Q69 54 66 48 Z" fill="#c0502b" />
      {/* chapéu com pena */}
      <path d="M44 30 Q30 4 18 12 Q30 14 40 32 Z" fill="#ffd400" strokeWidth={1.8} />
      <path d="M24 38 Q26 22 50 20 Q72 22 78 36 Q60 30 50 32 Q36 32 24 38 Z" fill="#7b4fd8" />
      <path d="M22 38 Q50 30 80 38 L78 42 Q50 34 24 42 Z" fill="#5a35a8" />
      <Cara emocao={emocao} y={51} boca={60} boch={[59, 14]} suor={[74, 50]} />
    </g>
  )
}

function Capitao({ emocao }: P) {
  return (
    <g stroke={LINHA} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* casaco */}
      <path d="M26 97 L30 74 Q50 64 70 74 L74 97 Z" fill="#1f3f7a" />
      <path d="M50 68 L50 97" stroke="#14295a" />
      {[78, 86, 94].map((y) => <circle key={y} cx={45} cy={y} r={1.8} fill="#ffd400" strokeWidth={1} />)}
      {[78, 86, 94].map((y) => <circle key={y} cx={55} cy={y} r={1.8} fill="#ffd400" strokeWidth={1} />)}
      <path d="M24 72 Q30 66 36 70 L34 76 Z M76 72 Q70 66 64 70 L66 76 Z" fill="#ffd400" strokeWidth={1.6} />
      {/* luneta */}
      <rect x={76} y={72} width={18} height={6} rx={2} fill="#c99a5b" transform="rotate(-20 85 75)" />
      {/* cabeça e barba */}
      <circle cx={50} cy={48} r={24} fill={PELE} />
      <path d="M30 56 Q34 74 50 74 Q66 74 70 56 Q64 66 50 66 Q36 66 30 56 Z" fill="#6b4423" />
      {/* chapéu de capitão */}
      <path d="M18 36 Q50 6 82 36 Q66 30 50 32 Q34 30 18 36 Z" fill="#1f3f7a" />
      <path d="M18 36 Q50 26 82 36" fill="none" stroke="#ffd400" strokeWidth={2} />
      <circle cx={50} cy={24} r={4} fill="#fff" strokeWidth={1.6} />
      <Cara emocao={emocao} y={50} boca={60} boch={[58, 15]} suor={[76, 50]} />
    </g>
  )
}

const HEROIS: Record<string, (p: P) => JSX.Element> = {
  guerreiro: Guerreiro,
  mago: Mago,
  hiperfocado: (p) => <Mago {...p} cor="#d83b3b" escuro="#9e2626" />,
  explorador: Explorador,
  alienzinho: Alienzinho,
  disco: Disco,
  andarilho: Andarilho,
  estrategista: Organizador,
  bardo: Bardo,
  capitao: Capitao,
}
// Classes novas usam os desenhos existentes.
HEROIS.sentinela = HEROIS.guerreiro
HEROIS.arquiteto = HEROIS.mago
HEROIS.caos = HEROIS.explorador

export function Sprite({ classe, tamanho = 96, pulando = false, emocao = 'bem' }: { classe: string; tamanho?: number; pulando?: boolean; emocao?: Emocao }) {
  const Desenho = HEROIS[classe] ?? HEROIS.explorador
  return (
    <svg className={pulando ? 'sprite heroi pulando' : 'sprite heroi'} viewBox="0 0 100 100" width={tamanho} height={tamanho} aria-hidden>
      <Desenho emocao={emocao} />
    </svg>
  )
}
