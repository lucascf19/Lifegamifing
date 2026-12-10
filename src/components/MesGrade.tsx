import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { chipsDoDia, gradeDoMes } from '../lib/agenda'
import { deIsoDia } from '../lib/dates'
import type { Compromisso, Tarefa } from '../lib/types'

/** Mês em grade estilo TimeTree: barrinhas coloridas por dia. */
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const MAX_CHIPS = 3

/** Mês em grade: cada dia mostra barrinhas coloridas dos eventos/tarefas. Tocar num dia mostra tudo dele embaixo. */
export function MesGrade({ dia, hoje, aoEscolher, compromissos, tarefas }: {
  dia: string; hoje: string; aoEscolher: (d: string) => void; compromissos: Compromisso[]; tarefas: Tarefa[]
}) {
  const { userId, etiquetas, lembretes } = useStore()
  const sel = deIsoDia(dia)
  const [ref, setRef] = useState({ ano: sel.getFullYear(), mes: sel.getMonth() })
  useEffect(() => { const d = deIsoDia(dia); setRef({ ano: d.getFullYear(), mes: d.getMonth() }) }, [dia])
  const datas = useMemo(() => gradeDoMes(ref.ano, ref.mes), [ref])
  const semanas = datas[35].slice(0, 7) === `${ref.ano}-${String(ref.mes + 1).padStart(2, '0')}` ? 6 : 5
  const corEtq = (id: string | null | undefined) => etiquetas.find((e) => e.id === id)?.cor
  const mover = (n: number) => setRef(({ ano, mes }) => { const d = new Date(ano, mes + n, 1); return { ano: d.getFullYear(), mes: d.getMonth() } })

  return (
    <div className="mes-grade">
      <div className="mes-topo">
        <button className="seta" onClick={() => mover(-1)} aria-label="Mês anterior">◀</button>
        <strong>{MESES[ref.mes]} {ref.ano}</strong>
        <button className="btn-hoje" onClick={() => aoEscolher(hoje)}>Hoje</button>
        <button className="seta" onClick={() => mover(1)} aria-label="Próximo mês">▶</button>
      </div>
      <div className="mes-semana">{['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((d, i) => <span key={d} className={i === 0 ? 'dom' : i === 6 ? 'sab' : ''}>{d}</span>)}</div>
      <div className="mes-dias">
        {datas.slice(0, semanas * 7).map((iso, i) => {
          const d = deIsoDia(iso)
          const fora = d.getMonth() !== ref.mes
          const chips = chipsDoDia(iso, compromissos, tarefas, userId, corEtq, lembretes)
          return (
            <button key={iso} className={`mes-dia ${fora ? 'fora' : ''} ${iso === dia ? 'sel' : ''} ${iso === hoje ? 'hoje' : ''} ${i % 7 === 0 ? 'dom' : i % 7 === 6 ? 'sab' : ''}`}
              onClick={() => aoEscolher(iso)} aria-label={`${d.getDate()}: ${chips.length} itens`}>
              <span className="mes-num">{d.getDate()}</span>
              {chips.slice(0, MAX_CHIPS).map((c) => (
                <span key={c.id} className={`chip-dia ${c.feito ? 'feito' : ''}`} style={{ background: c.cor }}>{c.titulo}</span>
              ))}
              {chips.length > MAX_CHIPS && <span className="chip-mais">+{chips.length - MAX_CHIPS}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
