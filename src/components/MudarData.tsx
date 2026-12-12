import { useState } from 'react'
import { useStore } from '../lib/store'
import { deIsoDia, isoDia, somaDias } from '../lib/dates'
import { textoData } from '../lib/adiar'
import type { Tarefa } from '../lib/types'
import { Modal } from './ui'

/** Escolha rápida de data para uma tarefa (abre ao deslizar a tarefa para o lado no Início). */
export function MudarData({ tarefa, aoFechar }: { tarefa: Tarefa; aoFechar: () => void }) {
  const { moverTarefa } = useStore()
  const hoje = isoDia()
  const em = (n: number) => isoDia(somaDias(deIsoDia(hoje), n))
  const seg = (() => { const d = deIsoDia(hoje); const n = ((8 - d.getDay()) % 7) || 7; return em(n) })()
  const [outra, setOutra] = useState(tarefa.data_limite ?? em(1))
  const ir = async (data: string | null) => { aoFechar(); await moverTarefa(tarefa.id, data) }
  const opcoes = [
    { nome: 'Hoje', data: hoje }, { nome: 'Amanhã', data: em(1) },
    { nome: 'Depois de amanhã', data: em(2) }, { nome: 'Próxima segunda', data: seg },
  ].filter((o, i, l) => o.data !== tarefa.data_limite && l.findIndex((x) => x.data === o.data) === i)
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Mudar data">
      <p className="dialogo-claro">📜 {tarefa.titulo}{tarefa.data_limite && <small className="sub-claro"> · marcada para {textoData(tarefa.data_limite, tarefa.hora)}</small>}</p>
      <div className="opcoes-data">
        {opcoes.map((o) => (
          <button key={o.nome} className="btn" onClick={() => ir(o.data)}>{o.nome}<small> · {textoData(o.data, null)}</small></button>
        ))}
        {tarefa.data_limite && <button className="btn" onClick={() => ir(null)}>Sem data</button>}
      </div>
      <label className="campo">Outra data
        <div className="linha">
          <input type="date" value={outra} onChange={(e) => setOutra(e.target.value)} />
          <button className="btn btn-principal" disabled={!outra || outra === tarefa.data_limite} onClick={() => ir(outra)}>▶ OK</button>
        </div>
      </label>
    </Modal>
  )
}
