import { useStore } from '../lib/store'
import { SENTIMENTOS } from '../lib/game'
import { Modal } from './ui'

const PERGUNTA: Record<string, string> = {
  diario: 'Como você está hoje?',
  tarefa: 'Tarefa feita! Como você está se sentindo?',
  habito: 'Hábito cumprido! Como você está?',
  compromisso: 'Compromisso cumprido. Como foi? Como você está?',
  foco: 'Pomodoro concluído! Como está sua cabeça?',
}

export function HumorModal() {
  const { pedidoHumor, responderHumor } = useStore()
  if (!pedidoHumor) return null
  return (
    <Modal aberto aoFechar={() => responderHumor(null)} titulo="COMO VOCÊ ESTÁ?">
      <p className="dialogo-claro">{PERGUNTA[pedidoHumor.origem]}{pedidoHumor.referencia ? <small><br />{pedidoHumor.referencia}</small> : null}</p>
      <div className="humores">
        {SENTIMENTOS.map((s) => (
          <button key={s.id} className="humor-btn" style={{ background: s.cor }} onClick={() => responderHumor(s.id)}>
            <span>{s.emoji}</span><small>{s.nome}</small>
          </button>
        ))}
      </div>
      <button className="btn btn-link" onClick={() => responderHumor(null)}>Pular</button>
    </Modal>
  )
}
