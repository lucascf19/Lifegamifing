import { useState } from 'react'
import { useStore } from '../lib/store'
import type { Lembrete, RepeteLembrete } from '../lib/types'
import { Modal } from '../components/ui'

const REPETE: { id: RepeteLembrete; nome: string }[] = [
  { id: 'anual', nome: 'Todo ano' },
  { id: 'mensal', nome: 'Todo mês' },
  { id: 'semanal', nome: 'Toda semana' },
  { id: null, nome: 'Só uma vez' },
]

/** Lembrete: só para lembrar (aniversários, datas). Sem caixinha, sem pontos, sem notificação. */
export function LembreteForm({ lembrete, diaInicial, aoFechar }: { lembrete: Lembrete | null; diaInicial: string; aoFechar: () => void }) {
  const { salvarLembrete, apagarLembrete, parceria, userId } = useStore()
  const casal = parceria?.status === 'aceita' ? parceria : null
  const doParceiro = !!lembrete && lembrete.user_id !== userId
  const [titulo, setTitulo] = useState(lembrete?.titulo ?? '')
  const [dia, setDia] = useState(lembrete?.dia ?? diaInicial)
  const [comHora, setComHora] = useState(!!lembrete?.hora)
  const [hr, setHr] = useState(lembrete?.hora?.slice(0, 5) ?? '09:00')
  const [repete, setRepete] = useState<RepeteLembrete>(lembrete ? lembrete.repete : 'anual')
  const [notas, setNotas] = useState(lembrete?.notas ?? '')
  const [ocupado, setOcupado] = useState(false)

  async function salvar() {
    if (!titulo.trim() || !dia) return
    setOcupado(true)
    try {
      await salvarLembrete({ id: lembrete?.id, titulo, dia, hora: comHora ? hr : null, repete, notas })
      aoFechar()
    } finally { setOcupado(false) }
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={doParceiro ? `LEMBRETE DE ${casal?.outro_nome.toUpperCase() ?? 'PARCEIRO'}` : lembrete ? 'EDITAR LEMBRETE' : 'NOVO LEMBRETE'}>
      <div className="form">
        <small className="aviso-lembrete">🔔 Só para lembrar: não tem caixinha, não dá nem tira pontos e não manda notificação.</small>
        {casal && (
          <small className="aviso-casal">👥 {doParceiro
            ? `Lembrete de ${casal.outro_nome}. Você pode ajustar; só ${casal.outro_nome} pode apagar.`
            : `${casal.outro_nome} também vê e pode ajustar este lembrete.`}</small>
        )}
        <label>
          O quê?
          <input autoFocus maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Aniversário da Ana" />
        </label>
        <label>{repete === 'anual' ? 'Data (se souber o ano, mostra a idade)' : 'Data'}
          <input type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
        </label>
        <div className="campo">
          <span>Repete</span>
          <div className="segmentos">
            {REPETE.map((r) => (
              <button key={String(r.id)} type="button" className={repete === r.id ? 'on' : ''} onClick={() => setRepete(r.id)}>{r.nome}</button>
            ))}
          </div>
        </div>
        <label className="check-linha">
          <input type="checkbox" checked={comHora} onChange={(e) => setComHora(e.target.checked)} />
          Tem horário
        </label>
        {comHora && <label>Hora<input type="time" value={hr} onChange={(e) => setHr(e.target.value)} /></label>}
        <label>Notas (opcional)<textarea rows={2} maxLength={2000} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ex.: ideia de presente" /></label>
        <button className="btn btn-principal" disabled={!titulo.trim() || !dia || ocupado} onClick={salvar}>▶ SALVAR</button>
        {lembrete && !doParceiro && (
          <button className="btn btn-perigo" onClick={async () => { if (confirm(`Apagar "${lembrete.titulo}"?`)) { await apagarLembrete(lembrete.id); aoFechar() } }}>Apagar lembrete</button>
        )}
      </div>
    </Modal>
  )
}
