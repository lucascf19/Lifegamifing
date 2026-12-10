import { useState } from 'react'
import { useStore } from '../lib/store'
import { isoDia } from '../lib/dates'
import type { Prazo } from '../lib/types'
import { Modal } from '../components/ui'
import { CompromissoForm, MissaoForm } from './Formularios'
import { TarefaForm } from './Tarefas'
import { LembreteForm } from './LembreteForm'

export type TipoNovo = 'tarefa' | 'habito' | 'evento' | 'lembrete'

/**
 * O "+" de qualquer aba abre isto: primeiro escolhe O QUE criar (tarefa, hábito, evento ou lembrete),
 * depois abre o formulário certo. Eventos e lembretes são compartilhados com a agenda do casal.
 */
export function NovoItem({ aoFechar, dia, prazo = 'curto', etiqueta = null }: {
  aoFechar: () => void
  dia?: string
  prazo?: Prazo
  etiqueta?: string | null
}) {
  const { parceria } = useStore()
  const [tipo, setTipo] = useState<TipoNovo | null>(null)
  const casal = parceria?.status === 'aceita' ? parceria.outro_nome : null

  if (tipo === 'tarefa') return <TarefaForm tarefa={null} prazoInicial={prazo} etiquetaInicial={etiqueta} aoFechar={aoFechar} />
  if (tipo === 'habito') return <MissaoForm missao={null} tipoInicial="rotina" aoFechar={aoFechar} />
  if (tipo === 'lembrete') return <LembreteForm lembrete={null} diaInicial={dia ?? isoDia()} aoFechar={aoFechar} />
  if (tipo === 'evento') return <CompromissoForm comp={null} diaInicial={dia ?? isoDia()} aoFechar={aoFechar} />

  const opcoes: { id: TipoNovo; icone: string; nome: string; desc: string }[] = [
    { id: 'tarefa', icone: '📜', nome: 'Tarefa', desc: 'Algo para fazer uma vez (ou que repete), com pasta/etiqueta. Só sua.' },
    { id: 'habito', icone: '⚔', nome: 'Hábito', desc: 'Rotina que se repete e dá energia (ler, alongar, estudar). Só sua.' },
    { id: 'evento', icone: '📅', nome: 'Evento', desc: casal ? `Hora marcada na agenda. 👥 ${casal} também vê.` : 'Hora marcada na agenda (consulta, reunião, festa).' },
    { id: 'lembrete', icone: '🔔', nome: 'Lembrete', desc: `Só para lembrar: aniversários, datas. Sem caixinha e sem pontos.${casal ? ` 👥 ${casal} também vê.` : ''}` },
  ]
  return (
    <Modal aberto aoFechar={aoFechar} titulo="O QUE VAI CRIAR?">
      <div className="novo-tipos">
        {opcoes.map((o) => (
          <button key={o.id} className={`novo-tipo ${o.id}`} onClick={() => setTipo(o.id)}>
            <span className="novo-icone" aria-hidden>{o.icone}</span>
            <span><strong>{o.nome}</strong><small>{o.desc}</small></span>
          </button>
        ))}
      </div>
    </Modal>
  )
}
