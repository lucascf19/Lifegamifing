import { useState } from 'react'
import { useStore } from '../lib/store'
import { excecaoDoDia, horarioNoDia } from '../lib/game'
import { DIAS_CURTOS, isoDia, somaDias, deIsoDia } from '../lib/dates'
import { textoData } from '../lib/adiar'
import type { Compromisso, Missao, Tarefa } from '../lib/types'
import { Modal } from '../components/ui'
import { MissaoForm, CompromissoForm } from './Formularios'
import { TarefaAberta } from './ResumoTarefa'

/** O que foi tocado na tela inicial / calendário. */
export type ItemAberto =
  | { tipo: 'missao'; missao: Missao; dia: string }
  | { tipo: 'tarefa'; tarefa: Tarefa }
  | { tipo: 'compromisso'; comp: Compromisso; dia: string }

/** Tocar num item abre isto: rotina → opções (pular hoje / mudar só esta vez / editar);
 *  tarefa → resumo rápido (editar pelo lápis); compromisso → o formulário de edição direto. */
export function OpcoesItem({ item, aoFechar }: { item: ItemAberto; aoFechar: () => void }) {
  if (item.tipo === 'tarefa') return <TarefaAberta tarefa={item.tarefa} aoFechar={aoFechar} />
  if (item.tipo === 'compromisso') return <CompromissoForm comp={item.comp} diaInicial={item.dia} aoFechar={aoFechar} />
  return <OpcoesRotina missao={item.missao} dia={item.dia} aoFechar={aoFechar} />
}

function OpcoesRotina({ missao: m, dia, aoFechar }: { missao: Missao; dia: string; aoFechar: () => void }) {
  const { pularRotina, moverRotina, desfazerExcecao } = useStore()
  const [tela, setTela] = useState<'menu' | 'mover' | 'editar'>('menu')
  const ex = excecaoDoDia(m, dia)
  // Se esta ocorrência já veio de outro dia, a exceção a mexer é a do dia original.
  const origem = ex && ex.novo_dia === dia && ex.dia !== dia ? ex.dia : dia
  const horaHoje = horarioNoDia(m, dia)?.slice(0, 5) ?? ''
  const [novoDia, setNovoDia] = useState(isoDia(somaDias(deIsoDia(dia), 1)))
  const [novaHora, setNovaHora] = useState(horaHoje)
  const [ocupado, setOcupado] = useState(false)

  const fazer = async (fn: () => Promise<void>) => {
    setOcupado(true)
    try { await fn(); aoFechar() } catch { /* aviso já aparece */ } finally { setOcupado(false) }
  }

  if (tela === 'editar') return <MissaoForm missao={m} tipoInicial="rotina" aoFechar={aoFechar} />

  const regra = `${m.dias.length ? m.dias.map((d) => DIAS_CURTOS[d]).join(' ') : 'todo dia'}${m.horario ? ' · ' + m.horario.slice(0, 5) : ''}`
  const rapidos = [1, 2, 3, 4, 5, 6].map((k) => isoDia(somaDias(deIsoDia(dia), k)))

  return (
    <Modal aberto aoFechar={aoFechar} titulo="ROTINA">
      <div className="form">
        <p className="opcoes-titulo"><strong>{m.titulo}</strong><small>Rotina: {regra}</small></p>

        {ex && (
          <div className="opcoes-aviso">
            {ex.novo_dia === null
              ? `Marcada como “não vou fazer” em ${textoData(ex.dia, null)}.`
              : ex.dia === dia && ex.novo_dia !== dia
                ? `Mudada só desta vez para ${textoData(ex.novo_dia, ex.novo_horario)}.`
                : `Veio de ${textoData(ex.dia, null)} (mudada só desta vez).`}
            <button className="btn btn-link" disabled={ocupado} onClick={() => fazer(() => desfazerExcecao(ex.id))}>↺ Desfazer (voltar ao normal)</button>
          </div>
        )}

        {tela === 'menu' ? (
          <>
            <button className="btn" disabled={ocupado} onClick={() => fazer(() => pularRotina(m.id, origem))}>
              🚫 Não vou fazer {dia === isoDia() ? 'hoje' : 'neste dia'}
            </button>
            <button className="btn" disabled={ocupado} onClick={() => setTela('mover')}>📅 Mudar dia/hora só desta vez</button>
            <button className="btn" disabled={ocupado} onClick={() => setTela('editar')}>✎ Editar a rotina (todas as vezes)</button>
            <small>“Não vou fazer” e “Mudar só desta vez” não mexem na rotina: na próxima semana ela volta normal.</small>
          </>
        ) : (
          <>
            <div className="campo">
              <span>Para qual dia?</span>
              <div className="dias-rapidos">
                {rapidos.map((iso) => (
                  <button key={iso} className={iso === novoDia ? 'on' : ''} onClick={() => setNovoDia(iso)}>
                    {k(iso, dia)}
                  </button>
                ))}
              </div>
              <input type="date" value={novoDia} min={isoDia()} onChange={(e) => e.target.value && setNovoDia(e.target.value)} />
            </div>
            <label>Hora (pode deixar vazio)<input type="time" value={novaHora} onChange={(e) => setNovaHora(e.target.value)} /></label>
            <button className="btn btn-principal" disabled={ocupado || !novoDia}
              onClick={() => fazer(() => moverRotina(m.id, origem, novoDia, novaHora || null))}>
              ▶ Mudar para {textoData(novoDia, novaHora || null)}
            </button>
            <button className="btn btn-link" onClick={() => setTela('menu')}>◀ Voltar</button>
          </>
        )}
      </div>
    </Modal>
  )
}

/** Rótulo curto do botão de dia: "Amanhã", "Sex 12"… */
function k(iso: string, base: string) {
  const d = deIsoDia(iso)
  if (iso === isoDia(somaDias(deIsoDia(base), 1))) return 'Amanhã'
  return `${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d.getDay()]} ${d.getDate()}`
}
