import { useStore } from '../lib/store'
import { Modal } from './ui'

/** Aberto ao tocar na notificação do remédio: mesmas 3 opções. */
export function DoseModal() {
  const { doseAberta, fecharDose, remedios, doses, alternarDose, pularDose } = useStore()
  if (!doseAberta) return null
  const r = remedios.find((x) => x.id === doseAberta.remedioId)
  if (!r) return null
  const { dia, horario } = doseAberta
  const ja = doses.find((d) => d.remedio_id === r.id && d.dia === dia && d.horario.slice(0, 5) === horario.slice(0, 5))
  return (
    <Modal aberto aoFechar={fecharDose} titulo="HORA DO REMÉDIO">
      <div className="form dose-modal">
        <p className="dose-nome">💊 <b>{r.nome}</b><br /><small>{r.dose ?? ''} · {horario.slice(0, 5)}</small></p>
        {ja ? (
          <p className="sub-claro">{ja.pulada ? 'Você marcou que não vai tomar esta dose hoje.' : '✔ Esta dose já foi registrada.'}</p>
        ) : (
          <>
            <button className="btn btn-principal" onClick={async () => { await alternarDose(r.id, dia, horario, true); fecharDose() }}>💊 TOMAR AGORA</button>
            <button className="btn" onClick={fecharDose}>⏳ Depois (deixe a notificação)</button>
            <button className="btn btn-perigo" onClick={async () => { await pularDose(r.id, dia, horario); fecharDose() }}>✕ Não vou tomar hoje</button>
          </>
        )}
      </div>
    </Modal>
  )
}
