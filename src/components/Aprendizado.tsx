// v6 etapa 4: resumo da noite (Início) e "O que te cansa" (Herói).
import { useState } from 'react'
import { useStore } from '../lib/store'
import { isoDia } from '../lib/dates'
import { chaveItem, feitosHoje, perfilDeCansaco, respostasDe, textoEnergia, type ItemResultado } from '../lib/aprendizado'
import { Caixa, Modal } from './ui'

const CHAVE_RESUMO = 'resumo-noite'
export const HORA_RESUMO = 20

/** Mostra o resumo? Depois das 20h, com algo feito hoje, se ainda não foi fechado hoje. */
export function querResumo(n: number, agora = new Date()) {
  return n > 0 && agora.getHours() >= HORA_RESUMO && localStorage.getItem(CHAVE_RESUMO) !== isoDia(agora)
}

/** Resumo opcional à noite: "hoje te cansou mais ou menos do que o app achou?", item por item. */
export function ResumoNoite() {
  const store = useStore()
  const { heroi, ajustarItem } = store
  const [fechado, setFechado] = useState(false)
  const [msg, setMsg] = useState<Record<string, string>>({})
  const itens = feitosHoje({ ...store, config: heroi?.config })
  if (fechado || !querResumo(itens.length)) return null
  const fechar = () => { localStorage.setItem(CHAVE_RESUMO, isoDia()); setFechado(true) }
  const responder = async (i: ItemResultado, r: 'menos' | 'mais') => {
    const t = await ajustarItem(i, r)
    if (t) setMsg((m) => ({ ...m, [chaveItem(i)]: t }))
  }
  return (
    <Caixa escura className="resumo-noite">
      <p className="dialogo">🌙 Resumo do dia: algo te cansou mais ou menos do que eu achei? (opcional)</p>
      <ul className="lista">
        {itens.slice(0, 8).map((i) => {
          const k = chaveItem(i)
          return (
            <li key={k} className="item">
              <span className="item-titulo">{i.titulo}<small> · {i.gasto ? textoEnergia(i.alvo, i.gasto, i.recupera) : 'sem gasto'}</small>
                {msg[k] && <small className="mudou"><br />✍ {msg[k]}</small>}</span>
              {!msg[k] && (
                <span className="resumo-botoes">
                  <button className="pilula mini" onClick={() => responder(i, 'menos')}>{i.recupera ? 'recarregou menos' : 'menos'}</button>
                  <button className="pilula mini" onClick={() => responder(i, 'mais')}>{i.recupera ? 'recarregou mais' : 'mais'}</button>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <button className="btn btn-link" onClick={fechar}>Foi como o esperado · fechar</button>
    </Caixa>
  )
}

/** Tela "O que te cansa": o que mais gasta e o que mais recarrega, mudando com as respostas. */
export function OQueTeCansa({ aoFechar }: { aoFechar: () => void }) {
  const store = useStore()
  const { heroi, userId } = store
  const p = perfilDeCansaco({ ...store, config: heroi?.config, userId })
  const linha = (i: ItemResultado) => {
    const n = respostasDe(heroi?.config, i)
    return (
      <li key={chaveItem(i)} className="item">
        <span className="item-titulo">{i.titulo}{n > 0 && <small> · {n} resposta{n > 1 ? 's' : ''}</small>}</span>
        <strong className={i.recupera ? 'cura' : 'gasto'}>{textoEnergia(i.alvo, i.gasto, i.recupera)}</strong>
      </li>
    )
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="O QUE TE CANSA">
      <p className="sub-claro">Os números são os que você pôs, ajustados pelas suas respostas depois de cada coisa feita.</p>
      <h3 className="caixa-titulo">😓 O que mais te cansa</h3>
      {p.cansa.length ? <ul className="lista">{p.cansa.map(linha)}</ul> : <p className="sub-claro">Nada com gasto ainda.</p>}
      <h3 className="caixa-titulo">🔋 O que te recarrega</h3>
      {p.recarrega.length ? <ul className="lista">{p.recarrega.map(linha)}</ul> : <p className="sub-claro">Nada ainda.</p>}
    </Modal>
  )
}
