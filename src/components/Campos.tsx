import type { Repete } from '../lib/types'
import { DIAS_CURTOS } from '../lib/dates'
import { OPCOES_REPETE, textoDuracao } from '../lib/repete'

/** Atalhos de repetição + seletor de dias da semana. */
export function SeletorRepete({ repete, dias, aoMudar }: { repete: Repete; dias: number[]; aoMudar: (r: Repete, d: number[]) => void }) {
  const alterna = (d: number) => {
    const novo = dias.includes(d) ? dias.filter((x) => x !== d) : [...dias, d].sort()
    aoMudar(novo.length ? 'dias' : null, novo)
  }
  return (
    <div className="campo">
      <span>Repetir</span>
      <div className="pilulas">
        {OPCOES_REPETE.map((o) => {
          const on = (o.id === 'nao' && !repete) || o.id === repete
          return (
            <button key={o.id} type="button" className={`pilula ${on ? 'on' : ''}`}
              onClick={() => aoMudar(o.id === 'nao' ? null : o.id, o.id === 'dias' ? (dias.length ? dias : [new Date().getDay()]) : [])}>
              {o.id === 'nao' ? '✕ ' : '🔁 '}{o.nome}
            </button>
          )
        })}
      </div>
      {repete === 'dias' && (
        <>
          <div className="dias">
            {DIAS_CURTOS.map((l, i) => <button key={i} type="button" className={dias.includes(i) ? 'on' : ''} onClick={() => alterna(i)}>{l}</button>)}
          </div>
          <div className="pilulas">
            <button type="button" className="pilula mini" onClick={() => aoMudar('dias', [1, 2, 3, 4, 5])}>Seg–Sex</button>
            <button type="button" className="pilula mini" onClick={() => aoMudar('dias', [0, 6])}>Fim de semana</button>
            <button type="button" className="pilula mini" onClick={() => aoMudar('dias', [0, 1, 2, 3, 4, 5, 6])}>Todo dia</button>
          </div>
        </>
      )}
    </div>
  )
}

const ATALHOS = [15, 30, 45, 60, 90, 120, 180]

/** Duração livre (horas + minutos) com atalhos; mostra quando termina. */
export function SeletorDuracao({ minutos, aoMudar, horaInicio, opcional = false }: { minutos: number; aoMudar: (m: number) => void; horaInicio?: string; opcional?: boolean }) {
  const h = Math.floor(minutos / 60), m = minutos % 60
  let fim = ''
  if (horaInicio && minutos > 0) {
    const [hh, mm] = horaInicio.split(':').map(Number)
    const t = hh * 60 + mm + minutos
    fim = `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}${t >= 1440 ? ' (dia seguinte)' : ''}`
  }
  return (
    <div className="campo">
      <span>Duração{opcional ? ' (opcional)' : ''}</span>
      <div className="pilulas">
        {opcional && <button type="button" className={`pilula ${minutos === 0 ? 'on' : ''}`} onClick={() => aoMudar(0)}>Sem duração</button>}
        {ATALHOS.map((n) => <button key={n} type="button" className={`pilula ${minutos === n ? 'on' : ''}`} onClick={() => aoMudar(n)}>{textoDuracao(n)}</button>)}
      </div>
      <div className="duracao-livre">
        <label><input type="number" inputMode="numeric" min={0} max={23} value={h} onChange={(e) => aoMudar(Math.min(23, Math.max(0, Number(e.target.value) || 0)) * 60 + m)} /> h</label>
        <label><input type="number" inputMode="numeric" min={0} max={59} step={5} value={m} onChange={(e) => aoMudar(h * 60 + Math.min(59, Math.max(0, Number(e.target.value) || 0)))} /> min</label>
        {fim && <span className="termina">⏱ termina às <b>{fim}</b></span>}
      </div>
    </div>
  )
}
