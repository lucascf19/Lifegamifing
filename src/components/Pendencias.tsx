import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { chipsDoDia } from '../lib/agenda'
import { dataBonita, deIsoDia, isoDia, somaDias } from '../lib/dates'
import type { Tarefa } from '../lib/types'
import { MesGrade } from './MesGrade'
import { Modal } from './ui'

const chave = (u: string) => `pendencias-visto:${u}`
const curta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/**
 * Ao abrir o app num dia novo: tarefas com data até ontem que ficaram sem fazer.
 * Para cada uma: "já fiz" ou escolher nova data numa grade do mês (vendo quais dias estão mais vazios).
 */
export function Pendencias() {
  const { userId, tarefas, compromissos, compromissosParceiro, etiquetas, lembretes, alternarTarefa, salvarTarefa } = useStore()
  const [hoje, setHoje] = useState(isoDia())
  const [aberto, setAberto] = useState(false)
  const [escolhendo, setEscolhendo] = useState<Tarefa | null>(null)
  const [dia, setDia] = useState(hoje)

  const pendentes = useMemo(
    () => tarefas.filter((t) => !t.concluida_em && t.data_limite && t.data_limite < hoje)
      .sort((a, b) => a.data_limite!.localeCompare(b.data_limite!) || a.prioridade - b.prioridade),
    [tarefas, hoje])

  // Abre uma vez por dia (também quando o app volta do fundo depois da meia-noite).
  useEffect(() => {
    const ver = () => {
      const h = isoDia()
      setHoje(h)
      if (localStorage.getItem(chave(userId)) !== h) setAberto(true)
    }
    ver()
    const vis = () => document.visibilityState === 'visible' && ver()
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [userId])

  const fechar = () => { localStorage.setItem(chave(userId), hoje); setAberto(false); setEscolhendo(null) }
  useEffect(() => { if (aberto && pendentes.length === 0) fechar() }, [aberto, pendentes.length]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!aberto || pendentes.length === 0) return null
  const todos = [...compromissos, ...compromissosParceiro]
  const corEtq = (id: string | null | undefined) => etiquetas.find((e) => e.id === id)?.cor
  const doDia = chipsDoDia(dia, todos, tarefas, userId, corEtq, lembretes)
  const amanha = isoDia(somaDias(deIsoDia(hoje), 1))

  async function mover(t: Tarefa, para: string | null) {
    setEscolhendo(null)
    await salvarTarefa({ id: t.id, titulo: t.titulo, prazo: t.prazo, data_limite: para })
  }

  if (escolhendo) {
    return (
      <Modal aberto aoFechar={() => setEscolhendo(null)} titulo="NOVA DATA">
        <p className="sub-claro">Para quando vai <b>{escolhendo.titulo}</b>? Toque num dia para ver o que já tem nele.</p>
        <div className="pend-rapido">
          <button className="btn" onClick={() => mover(escolhendo, hoje)}>Hoje</button>
          <button className="btn" onClick={() => mover(escolhendo, amanha)}>Amanhã</button>
          <button className="btn" onClick={() => mover(escolhendo, null)}>Sem data</button>
        </div>
        <MesGrade dia={dia} hoje={hoje} aoEscolher={setDia} compromissos={todos} tarefas={tarefas} />
        <h3 className="titulo-dia">{dataBonita(deIsoDia(dia))} · {doDia.length ? `${doDia.length} ${doDia.length === 1 ? 'item' : 'itens'}` : 'livre ✨'}</h3>
        {doDia.length > 0 && (
          <ul className="pend-dia">
            {doDia.map((c) => <li key={c.id}><i style={{ background: c.cor }} />{c.hora ? `${c.hora} · ` : ''}{c.titulo}</li>)}
          </ul>
        )}
        <button className="btn btn-principal" disabled={dia < hoje} onClick={() => mover(escolhendo, dia)}>
          📅 MOVER PARA {curta(dia)}
        </button>
      </Modal>
    )
  }

  return (
    <Modal aberto aoFechar={fechar} titulo="FICOU PARA TRÁS">
      <p className="sub-claro">{pendentes.length === 1 ? 'Uma tarefa passou da data' : `${pendentes.length} tarefas passaram da data`} sem ser marcada. Já fez ou quer escolher outro dia?</p>
      <ul className="pend-lista">
        {pendentes.map((t) => (
          <li key={t.id}>
            <div><b>{t.titulo}</b><small>era para {curta(t.data_limite!)}{t.hora ? ` às ${t.hora.slice(0, 5)}` : ''}</small></div>
            <div className="pend-acoes">
              <button className="btn" onClick={() => alternarTarefa(t.id)}>✔ Fiz</button>
              <button className="btn btn-principal" onClick={() => { setDia(amanha); setEscolhendo(t) }}>📅 Nova data</button>
            </div>
          </li>
        ))}
      </ul>
      <button className="btn" onClick={fechar}>Ver depois</button>
    </Modal>
  )
}
