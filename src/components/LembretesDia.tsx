import { useState } from 'react'
import { useStore } from '../lib/store'
import { anosDesde, lembretesDoDia } from '../lib/agenda'
import type { Lembrete } from '../lib/types'
import { LembreteForm } from '../screens/LembreteForm'

/** Lembretes de um dia (sem caixinha). Tocar abre para editar. Não mostra nada se não houver. */
export function LembretesDia({ dia }: { dia: string }) {
  const { lembretes, userId, parceria } = useStore()
  const [aberto, setAberto] = useState<Lembrete | null>(null)
  const doDia = lembretesDoDia(dia, lembretes)
  if (!doDia.length) return null
  return (
    <div className="lembretes-dia">
      {doDia.map((l) => {
        const anos = anosDesde(l, dia)
        const dele = l.user_id !== userId
        return (
          <button key={l.id} className="lembrete-item" onClick={() => setAberto(l)}>
            <span aria-hidden>🔔</span>
            <span>
              <strong>{l.titulo}</strong>
              <small>
                {[l.hora ? l.hora.slice(0, 5) : null, anos ? `${anos} ${anos === 1 ? 'ano' : 'anos'}` : null,
                  dele ? `👤 ${parceria?.outro_nome ?? ''}` : null, l.notas].filter(Boolean).join(' · ') || 'lembrete'}
              </small>
            </span>
          </button>
        )
      })}
      {aberto && <LembreteForm lembrete={aberto} diaInicial={dia} aoFechar={() => setAberto(null)} />}
    </div>
  )
}
