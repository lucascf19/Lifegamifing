import { useState } from 'react'
import { useStore } from '../lib/store'
import { chaveItem, lados, textoEnergia, textoResultado, type Resposta } from '../lib/aprendizado'
import { dividir } from '../lib/motor'
import type { Sentimento } from '../lib/types'
import { SENTIMENTOS } from '../lib/game'
import { Modal } from './ui'

const PERGUNTA: Record<string, string> = {
  diario: 'Como você está hoje?',
  tarefa: 'Tarefa feita! Como você está se sentindo?',
  habito: 'Hábito cumprido! Como você está?',
  compromisso: 'Compromisso cumprido. Como foi? Como você está?',
}

export function HumorModal() {
  const { pedidoHumor, responderHumor } = useStore()
  if (!pedidoHumor) return null
  if (pedidoHumor.item) return <JanelaResultado key={pedidoHumor.item.id + pedidoHumor.item.titulo} />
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

const OPCOES: { id: Resposta; nome: string }[] = [{ id: 'menos', nome: 'menos' }, { id: 'esperado', nome: 'o esperado' }, { id: 'mais', nome: 'mais' }]

function Linha({ rotulo, valor, aoMudar }: { rotulo: string; valor: Resposta | null; aoMudar: (r: Resposta | null) => void }) {
  return (
    <div className="campo">
      <span>{rotulo}</span>
      <div className="segmentos">
        {OPCOES.map((o) => (
          <button key={o.id} type="button" className={valor === o.id ? 'on' : ''} onClick={() => aoMudar(valor === o.id ? null : o.id)}>{o.nome}</button>
        ))}
      </div>
    </div>
  )
}

/**
 * v6 etapa 4: janela única depois de concluir (Modo RPG). Mostra o resultado e pergunta, opcional,
 * se cansou (ou recarregou) menos, o esperado ou mais. A resposta ajusta aquele item e aparece na hora.
 * Fechar não conta como resposta.
 */
function JanelaResultado() {
  const { pedidoHumor, responderResultado, fecharResultado, heroi } = useStore()
  const item = pedidoHumor!.item!
  const sugerido = !!heroi?.config?.gasto_sugerido?.includes(chaveItem(item))
  const semGasto = !item.gasto
  const [valor, setValor] = useState<number | null>(null)
  const prev = dividir(item.alvo, item.gasto)
  const s = item.recupera ? '+' : '−'
  const [corpo, setCorpo] = useState<Resposta | null>(null)
  const [cabeca, setCabeca] = useState<Resposta | null>(null)
  const [sent, setSent] = useState<Sentimento | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [mudou, setMudou] = useState<string | null>(null)
  const l = lados(item.alvo)
  const r = item.recupera
  async function enviar() {
    setOcupado(true)
    const t = await responderResultado(l.corpo ? corpo : null, l.cabeca ? cabeca : null, sent, valor)
    setOcupado(false)
    if (t) setMudou(t)
  }
  if (mudou) return (
    <Modal aberto aoFechar={fecharResultado} titulo="ANOTADO!">
      <p className="dialogo-claro">✍ {mudou}</p>
      <button className="btn btn-principal" onClick={fecharResultado}>OK</button>
    </Modal>
  )
  const algo = corpo || cabeca || sent || valor != null
  return (
    <Modal aberto aoFechar={fecharResultado} titulo="FEITO!">
      <p className="dialogo-claro resultado-titulo">{semGasto ? `🎉 ${item.xp > 0 ? `+${item.xp} XP` : 'Feito!'}` : textoResultado(item)}<small><br />{item.titulo}</small></p>
      {semGasto ? (
        <div className="campo">
          <span>{r ? 'Quanto te recarregou?' : 'Quanto isso te cansou?'} <small>(fica anotado para as próximas vezes)</small></span>
          <div className="pilulas">
            {[0, 5, 10, 15, 20].map((n) => (
              <button key={n} type="button" className={`pilula ${valor === n ? 'on' : ''}`} onClick={() => setValor(valor === n ? null : n)}>
                {n ? textoEnergia(item.alvo, n, r) : 'nada'}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <p className="sub-claro">{sugerido
            ? `💡 Eu sugeri ${textoEnergia(item.alvo, item.gasto, r)} para isto. Foi mais ou menos isso?`
            : 'Me ajuda a aprender? (opcional)'}</p>
          {l.corpo && <Linha rotulo={`${r ? '💪 O corpo recarregou' : '💪 O corpo cansou'} (previsto: ${s}${prev.hp} HP)`} valor={corpo} aoMudar={setCorpo} />}
          {l.cabeca && <Linha rotulo={`${r ? '🧠 A cabeça recarregou' : '🧠 A cabeça cansou'} (previsto: ${s}${prev.mp} MP)`} valor={cabeca} aoMudar={setCabeca} />}
        </>
      )}
      <div className="humores humores-mini">
        {SENTIMENTOS.map((s) => (
          <button key={s.id} className={`humor-btn ${sent === s.id ? 'on' : ''}`} style={{ background: s.cor }} onClick={() => setSent(sent === s.id ? null : s.id)} aria-pressed={sent === s.id}>
            <span>{s.emoji}</span><small>{s.nome}</small>
          </button>
        ))}
      </div>
      <button className="btn btn-principal" disabled={!algo || ocupado} onClick={enviar}>✔ RESPONDER</button>
      <button className="btn btn-link" onClick={fecharResultado}>Agora não</button>
    </Modal>
  )
}
