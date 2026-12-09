import { useEffect, type ReactNode } from 'react'
import { px } from '../lib/dates'

/** Caixa de diálogo estilo RPG de bolso. */
export function Caixa({ children, titulo, className = '', escura = false }: { children: ReactNode; titulo?: string; className?: string; escura?: boolean }) {
  return (
    <section className={`caixa ${escura ? 'caixa-escura' : ''} ${className}`}>
      {titulo && <h2 className="caixa-titulo">{px(titulo)}</h2>}
      {children}
    </section>
  )
}

export function Barra({ rotulo, valor, max, tipo, semNumero = false }: { rotulo: string; valor: number; max: number; tipo: 'hp' | 'mp' | 'xp' | 'agua' | 'rot'; semNumero?: boolean }) {
  const pct = Math.max(0, Math.min(100, (valor / max) * 100))
  const nivelCor = tipo === 'hp' ? (pct > 50 ? 'ok' : pct > 25 ? 'meio' : 'baixo') : ''
  return (
    <div className={`barra barra-${tipo} ${!rotulo ? 'sem-rotulo' : ''} ${semNumero ? 'sem-numero' : ''}`}>
      {rotulo && <span className="barra-rotulo">{rotulo}</span>}
      <div className="barra-trilho" role="progressbar" aria-valuenow={valor} aria-valuemax={max} aria-label={rotulo}>
        <div className={`barra-cheia ${nivelCor}`} style={{ width: `${pct}%` }} />
      </div>
      {!semNumero && <span className="barra-num">{valor}/{max}</span>}
    </div>
  )
}

export function Modal({ aberto, aoFechar, titulo, children }: { aberto: boolean; aoFechar: () => void; titulo: string; children: ReactNode }) {
  useEffect(() => {
    if (!aberto) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aberto, aoFechar])
  if (!aberto) return null
  return (
    <div className="modal-fundo" onClick={aoFechar}>
      <div className="modal caixa" role="dialog" aria-modal aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div className="modal-topo">
          <h2 className="caixa-titulo">{px(titulo)}</h2>
          <button className="btn-x" onClick={aoFechar} aria-label="Fechar">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Check({ marcado, aoClicar, rotulo }: { marcado: boolean; aoClicar: () => void; rotulo: string }) {
  return (
    <button className={`check ${marcado ? 'marcado' : ''}`} onClick={aoClicar} aria-pressed={marcado} aria-label={rotulo}>
      {marcado ? '✔' : ''}
    </button>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="vazio">{children}</p>
}
