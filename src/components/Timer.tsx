import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { agendarFimTimer, cancelarFimTimer } from '../lib/notify'
import { PAUSA } from '../lib/game'

// Cronômetro único do app (movimento, casa, foco). Guarda o horário de início no aparelho,
// então continua certo mesmo se você sair do app ou o celular bloquear.

export type TipoTimer = 'movimento' | 'casa' | 'foco'
interface Estado { tipo: TipoTimer; inicio: number; minutos: number; fase: 'trabalho' | 'pausa' }

const NOMES: Record<TipoTimer, string> = { movimento: '🏃 Movimento', casa: '🧹 Organizar a casa', foco: '🎯 Foco' }
const CHAVE = 'lifegaming-timer'

interface Ctx {
  timer: Estado | null
  restanteS: number
  iniciar: (tipo: TipoTimer, minutos: number) => void
  concluir: () => Promise<void>
  cancelar: () => void
}

const TimerCtx = createContext<Ctx | null>(null)
export const useTimer = () => {
  const c = useContext(TimerCtx)
  if (!c) throw new Error('useTimer fora do TimerProvider')
  return c
}

function ler(): Estado | null {
  try { return JSON.parse(localStorage.getItem(CHAVE) ?? 'null') } catch { return null }
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const { registrarTempo, avisar } = useStore()
  const [timer, setTimer] = useState<Estado | null>(ler)
  const [agora, setAgora] = useState(Date.now())
  const finalizando = useRef(false)

  const gravar = (e: Estado | null) => {
    if (e) localStorage.setItem(CHAVE, JSON.stringify(e))
    else localStorage.removeItem(CHAVE)
    setTimer(e)
  }

  const iniciar = useCallback((tipo: TipoTimer, minutos: number) => {
    const e: Estado = { tipo, inicio: Date.now(), minutos, fase: 'trabalho' }
    gravar(e)
    agendarFimTimer(new Date(e.inicio + minutos * 60_000), `${NOMES[tipo]}: tempo!`, tipo === 'foco' ? 'Pomodoro concluído. Hora da pausa de 5 min.' : 'Cronômetro concluído. Abra o app para ver seus pontos.').catch(() => {})
  }, [])

  const fechar = useCallback(async (e: Estado, minutosFeitos: number) => {
    if (finalizando.current) return
    finalizando.current = true
    try {
      if (e.fase === 'pausa') {
        gravar(null)
        avisar('☕ Pausa acabou. Quer outro pomodoro?')
        return
      }
      if (e.tipo === 'foco' && minutosFeitos >= e.minutos) {
        const p: Estado = { tipo: 'foco', inicio: Date.now(), minutos: PAUSA, fase: 'pausa' }
        gravar(p)
        agendarFimTimer(new Date(p.inicio + PAUSA * 60_000), '☕ Pausa acabou', 'Bora para mais um pomodoro?').catch(() => {})
      } else {
        gravar(null)
        cancelarFimTimer().catch(() => {})
      }
      if (minutosFeitos >= 1) await registrarTempo(e.tipo, minutosFeitos).catch(() => {})
      else avisar('Menos de 1 minuto: não registrei.')
    } finally {
      finalizando.current = false
    }
  }, [registrarTempo, avisar])

  useEffect(() => {
    if (!timer) return
    const id = window.setInterval(() => setAgora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [timer])

  const fim = timer ? timer.inicio + timer.minutos * 60_000 : 0
  useEffect(() => {
    if (timer && agora >= fim) fechar(timer, timer.minutos)
  }, [timer, agora, fim, fechar])

  const concluir = useCallback(async () => {
    if (!timer) return
    const feitos = Math.min(timer.minutos, Math.floor((Date.now() - timer.inicio) / 60_000))
    await fechar(timer, timer.fase === 'pausa' ? 0 : feitos)
  }, [timer, fechar])

  const cancelar = useCallback(() => {
    gravar(null)
    cancelarFimTimer().catch(() => {})
  }, [])

  const restanteS = timer ? Math.max(0, Math.ceil((fim - agora) / 1000)) : 0
  return <TimerCtx.Provider value={{ timer, restanteS, iniciar, concluir, cancelar }}>{children}</TimerCtx.Provider>
}

export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/** Barra fixa no topo enquanto um cronômetro está rodando. */
export function BarraTimer() {
  const { timer, restanteS, concluir, cancelar } = useTimer()
  if (!timer) return null
  const pct = 100 - (restanteS / (timer.minutos * 60)) * 100
  return (
    <div className="barra-timer" role="timer">
      <div className="barra-timer-fundo" style={{ width: `${pct}%` }} />
      <span className="barra-timer-nome">{timer.fase === 'pausa' ? '☕ Pausa' : NOMES[timer.tipo]}</span>
      <strong className="barra-timer-tempo">{mmss(restanteS)}</strong>
      <button onClick={concluir}>{timer.fase === 'pausa' ? 'Pular' : '✔ Terminei'}</button>
      <button onClick={() => { if (timer.fase === 'pausa' || confirm('Cancelar sem registrar?')) cancelar() }} aria-label="Cancelar">✕</button>
    </div>
  )
}
