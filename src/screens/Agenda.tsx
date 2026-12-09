import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { itensDoDia } from '../lib/agenda'
import { DIAS_NOMES, dataBonita, deIsoDia, hora, isoDia, somaDias } from '../lib/dates'
import { rotinaDoDia } from '../lib/game'
import type { Compromisso } from '../lib/types'
import { Caixa, Check, Vazio } from '../components/ui'
import { CompromissoForm } from './Formularios'

export function Agenda() {
  const { missoes, compromissos, conclusoes, alternarCompromisso, alternarMissao } = useStore()
  const hoje = isoDia()
  const [dia, setDia] = useState(hoje)
  const [inicioFaixa, setInicioFaixa] = useState(0)
  const [editando, setEditando] = useState<Compromisso | null | 'novo'>(null)

  const faixa = useMemo(() => Array.from({ length: 7 }, (_, i) => somaDias(new Date(), inicioFaixa + i)), [inicioFaixa])
  const itens = itensDoDia(dia, missoes, compromissos, conclusoes)
  const semHorario = missoes.filter((m) => !m.horario && rotinaDoDia(m, dia))
  const feitosHoje = new Set(conclusoes.filter((c) => c.dia === dia && c.missao_id).map((c) => c.missao_id))
  const agora = new Date()

  return (
    <div className="tela">
      <header className="topo">
        <h1>AGENDA</h1>
        <p className="sub">{dia === hoje ? 'Hoje · ' : ''}{dataBonita(deIsoDia(dia))}</p>
      </header>

      <div className="faixa-dias">
        <button className="seta" onClick={() => setInicioFaixa((x) => x - 7)} aria-label="Semana anterior">◀</button>
        {faixa.map((d) => {
          const iso = isoDia(d)
          const n = itensDoDia(iso, missoes, compromissos, conclusoes).filter((i) => i.tipo === 'compromisso').length
          return (
            <button key={iso} className={`dia ${iso === dia ? 'sel' : ''} ${iso === hoje ? 'hoje' : ''}`} onClick={() => setDia(iso)}>
              <small>{DIAS_NOMES[d.getDay()]}</small>
              <strong>{d.getDate()}</strong>
              <span className="pontos">{'•'.repeat(Math.min(n, 3))}</span>
            </button>
          )
        })}
        <button className="seta" onClick={() => setInicioFaixa((x) => x + 7)} aria-label="Próxima semana">▶</button>
      </div>
      {dia !== hoje && <button className="btn btn-link" onClick={() => { setDia(hoje); setInicioFaixa(0) }}>↺ Voltar para hoje</button>}

      <Caixa titulo="COM HORÁRIO">
        {itens.length === 0 ? (
          <Vazio>Nada marcado. Toque em <b>+</b> para adicionar um compromisso.</Vazio>
        ) : (
          <ul className="linha-tempo">
            {itens.map((i) => {
              const passou = i.fim < agora
              const agoraMesmo = i.inicio <= agora && i.fim > agora
              return (
                <li key={i.tipo + i.id} className={`evento ${i.tipo} ${i.feito ? 'feito' : ''} ${passou && !i.feito ? 'passou' : ''} ${agoraMesmo ? 'agora' : ''}`}>
                  <span className="evento-hora">{hora(i.inicio)}</span>
                  <button className="evento-corpo" onClick={() => i.tipo === 'compromisso' && setEditando(i.comp)}>
                    <strong>{i.tipo === 'missao' ? '⚔ ' : ''}{i.titulo}</strong>
                    <small>
                      {i.tipo === 'compromisso'
                        ? `até ${hora(i.fim)}${i.comp.local ? ' · ' + i.comp.local : ''}`
                        : 'missão de rotina'}
                      {agoraMesmo && ' · AGORA'}
                    </small>
                  </button>
                  <Check
                    marcado={i.feito}
                    rotulo={`Concluir ${i.titulo}`}
                    aoClicar={() => (i.tipo === 'compromisso' ? alternarCompromisso(i.id, dia) : alternarMissao(i.id, dia))}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </Caixa>

      {semHorario.length > 0 && (
        <Caixa titulo="ROTINA SEM HORÁRIO">
          <ul className="lista">
            {semHorario.map((m) => (
              <li key={m.id} className={`item ${feitosHoje.has(m.id) ? 'feito' : ''}`}>
                <span className={`tag ${m.energia}`}>{m.energia === 'hp' ? '♥' : '✦'}</span>
                <span className="item-titulo">{m.titulo}</span>
                <Check marcado={feitosHoje.has(m.id)} rotulo={`Concluir ${m.titulo}`} aoClicar={() => alternarMissao(m.id, dia)} />
              </li>
            ))}
          </ul>
        </Caixa>
      )}

      <button className="fab" onClick={() => setEditando('novo')} aria-label="Novo compromisso">+</button>
      {editando && (
        <CompromissoForm comp={editando === 'novo' ? null : editando} diaInicial={dia} aoFechar={() => setEditando(null)} />
      )}
    </div>
  )
}

