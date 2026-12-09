import { useState } from 'react'
import { useStore } from '../lib/store'
import type { Missao, TipoMissao } from '../lib/types'
import { DIAS_CURTOS, deIsoDia, isoDia, minutosAte } from '../lib/dates'
import { DIFICULDADE_NOME, XP_POR_DIFICULDADE, rotinaDoDia } from '../lib/game'
import { Caixa, Check, Vazio } from '../components/ui'
import { MissaoForm } from './Formularios'

export function Missoes() {
  const { missoes, conclusoes, alternarMissao } = useStore()
  const [aba, setAba] = useState<TipoMissao>('rotina')
  const [editando, setEditando] = useState<Missao | null | 'nova'>(null)
  const hoje = isoDia()
  const feitasHoje = new Set(conclusoes.filter((c) => c.dia === hoje && c.missao_id).map((c) => c.missao_id))

  const rotinas = missoes.filter((m) => m.tipo === 'rotina')
  const rotHoje = rotinas.filter((m) => rotinaDoDia(m, hoje))
  const rotOutras = rotinas.filter((m) => !rotinaDoDia(m, hoje))
  const jornadas = missoes.filter((m) => m.tipo === 'jornada')
  const jAbertas = jornadas.filter((m) => !m.concluida_em).sort((a, b) => (a.prazo ?? '9999').localeCompare(b.prazo ?? '9999'))
  const jFeitas = jornadas.filter((m) => m.concluida_em)

  const diaJornada = (m: Missao) => (m.concluida_em ? isoDia(new Date(m.concluida_em)) : hoje)

  return (
    <div className="tela">
      <header className="topo">
        <h1>MISSOES</h1>
        <div className="segmentos abas">
          <button className={aba === 'rotina' ? 'on' : ''} onClick={() => setAba('rotina')}>↻ Rotina</button>
          <button className={aba === 'jornada' ? 'on' : ''} onClick={() => setAba('jornada')}>★ Jornada</button>
        </div>
      </header>

      {aba === 'rotina' ? (
        <>
          <Caixa titulo="HOJE">
            {rotHoje.length === 0 ? <Vazio>Nenhuma rotina para hoje.</Vazio> : (
              <ul className="lista">
                {rotHoje.map((m) => (
                  <Linha key={m.id} m={m} feito={feitasHoje.has(m.id)} aoMarcar={() => alternarMissao(m.id, hoje)} aoEditar={() => setEditando(m)} />
                ))}
              </ul>
            )}
          </Caixa>
          {rotOutras.length > 0 && (
            <Caixa titulo="OUTROS DIAS">
              <ul className="lista">
                {rotOutras.map((m) => <Linha key={m.id} m={m} feito={false} aoEditar={() => setEditando(m)} />)}
              </ul>
            </Caixa>
          )}
        </>
      ) : (
        <>
          <Caixa titulo="EM ANDAMENTO">
            {jAbertas.length === 0 ? <Vazio>Nenhuma jornada aberta. Qual é o próximo grande passo?</Vazio> : (
              <ul className="lista">
                {jAbertas.map((m) => (
                  <Linha key={m.id} m={m} feito={false} aoMarcar={() => alternarMissao(m.id, hoje)} aoEditar={() => setEditando(m)} />
                ))}
              </ul>
            )}
          </Caixa>
          {jFeitas.length > 0 && (
            <Caixa titulo="CONCLUÍDAS">
              <ul className="lista">
                {jFeitas.map((m) => (
                  <Linha key={m.id} m={m} feito aoMarcar={() => alternarMissao(m.id, diaJornada(m))} aoEditar={() => setEditando(m)} />
                ))}
              </ul>
            </Caixa>
          )}
        </>
      )}

      <button className="fab" onClick={() => setEditando('nova')} aria-label="Nova missão">+</button>
      {editando && <MissaoForm missao={editando === 'nova' ? null : editando} tipoInicial={aba} aoFechar={() => setEditando(null)} />}
    </div>
  )
}

function Linha({ m, feito, aoMarcar, aoEditar }: { m: Missao; feito: boolean; aoMarcar?: () => void; aoEditar: () => void }) {
  return (
    <li className={`item ${feito ? 'feito' : ''}`}>
      <span className={`tag ${m.energia}`}>{m.energia === 'hp' ? '♥' : '✦'}</span>
      <button className="item-corpo" onClick={aoEditar}>
        <span className="item-titulo">{m.titulo}</span>
        <small>{detalhe(m)}</small>
      </button>
      {aoMarcar && <Check marcado={feito} rotulo={`Concluir ${m.titulo}`} aoClicar={aoMarcar} />}
    </li>
  )
}

function detalhe(m: Missao): string {
  const partes = [`${DIFICULDADE_NOME[m.dificuldade]} · +${XP_POR_DIFICULDADE[m.dificuldade]} XP`]
  if (m.tipo === 'rotina') {
    partes.push(m.dias.length === 0 || m.dias.length === 7 ? 'todo dia' : m.dias.map((d) => DIAS_CURTOS[d]).join(' '))
    if (m.horario) partes.push(m.horario.slice(0, 5))
  } else if (m.prazo && !m.concluida_em) {
    const dias = Math.ceil(minutosAte(deIsoDia(m.prazo)) / 1440)
    partes.push(dias < 0 ? `⚠ atrasada ${-dias}d` : dias === 0 ? 'prazo: hoje!' : `prazo em ${dias}d`)
  }
  return partes.join(' · ')
}
