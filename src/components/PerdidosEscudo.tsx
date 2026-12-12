import { useState } from 'react'
import { useStore } from '../lib/store'
import { isoDia, somaDias } from '../lib/dates'
import { perdidosNoEscudo } from '../lib/escudoAvisos'
import { Caixa } from './ui'

const CHAVE = 'escudo-perdidos-visto'
const vistos = (): string[] => { try { return JSON.parse(localStorage.getItem(CHAVE) ?? '[]') } catch { return [] } }
const diaCurto = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })
}

/** Depois de um dia de escudo: lista os eventos e lembretes daquele dia (nada tocou). Some ao tocar em "Entendi". */
export function PerdidosEscudo() {
  const { escudos, compromissos, lembretes, userId } = useStore()
  const [visto, setVisto] = useState(vistos)
  const hoje = isoDia()
  const semana = isoDia(somaDias(new Date(), -7))
  const dias = escudos.filter((d) => d < hoje && d >= semana && !visto.includes(d))
  if (!dias.length) return null
  const lista = perdidosNoEscudo(dias, hoje, new Date(), compromissos, lembretes, userId)
  const fechar = () => {
    const novo = [...visto, ...dias].filter((d) => d >= semana)
    localStorage.setItem(CHAVE, JSON.stringify(novo))
    setVisto(novo)
  }
  if (!lista.length) return null
  return (
    <Caixa titulo="🛡 ENQUANTO VOCÊ DESCANSAVA">
      <p className="sub-claro">Nada tocou no dia de escudo. Confira se ficou algo pra resolver:</p>
      <ul className="lista-perdidos">
        {lista.map((p, i) => (
          <li key={i}>{p.tipo === 'lembrete' ? '🔔' : '📅'} {p.titulo} <small className="sub-claro">· {diaCurto(p.dia)}{p.hora ? ' ' + p.hora : ''}</small></li>
        ))}
      </ul>
      <button className="btn" onClick={fechar}>✔ Entendi</button>
    </Caixa>
  )
}
