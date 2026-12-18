import { useState } from 'react'
import { useStore } from '../lib/store'
import type { Prazo, Tarefa } from '../lib/types'
import { motorLigado } from '../lib/motorApp'
import { ESFORCO_NOME, GASTO_POR_ESFORCO, PESO_NOME, XP_POR_PESO, dividir, ganhoDosPassos } from '../lib/motor'
import { deIsoDia, dataBonita, isoDia } from '../lib/dates'
import { textoDuracao, textoRepete } from '../lib/repete'
import { Modal } from '../components/ui'
import { cancelarCronometro, iniciarCronometro, pausarCronometro, retomarCronometro, useAgora, useCronometro } from '../lib/cronometro'
import { textoContagem } from '../lib/passos'
import { ListaPassos, TarefaForm } from './Tarefas'
import { BotaoNotaDaTarefa } from './Notas'

const NOME_PRAZO: Record<Prazo, string> = { curto: 'Curto', medio: 'Médio', longo: 'Longo' }
const XP_PRAZO: Record<Prazo, number> = { curto: 10, medio: 25, longo: 50 }
const PRIO = { 1: 'Alta', 2: 'Média', 3: 'Baixa' } as const
const ALVO = { hp: '♥ HP · corpo', mp: '✦ MP · mente', ambos: '♥✦ HP e MP' } as const

/** Tocar numa tarefa abre o resumo; a edição só abre pelo lápis. */
export function TarefaAberta({ tarefa, aoFechar }: { tarefa: Tarefa; aoFechar: () => void }) {
  const [editando, setEditando] = useState(false)
  if (editando) return <TarefaForm tarefa={tarefa} prazoInicial={tarefa.prazo} aoFechar={aoFechar} />
  return <ResumoTarefa tarefa={tarefa} aoEditar={() => setEditando(true)} aoFechar={aoFechar} />
}

function textoGasto(alvo: Tarefa['energia'], e: 1 | 2 | 3) {
  const { hp, mp } = dividir(alvo, GASTO_POR_ESFORCO[e])
  return [hp ? `−${hp} HP` : '', mp ? `−${mp} MP` : ''].filter(Boolean).join(' ')
}

function ResumoTarefa({ tarefa, aoEditar, aoFechar }: { tarefa: Tarefa; aoEditar: () => void; aoFechar: () => void }) {
  const store = useStore()
  // Usa a versão mais nova da lista (a tarefa pode ter mudado depois de aberta).
  const t = store.tarefas.find((x) => x.id === tarefa.id) ?? tarefa
  const v5 = motorLigado(store.heroi?.config)
  const etq = t.etiqueta_id ? store.etiquetas.find((e) => e.id === t.etiqueta_id) : undefined
  const hoje = isoDia()
  const atrasada = !t.concluida_em && !!t.data_limite && t.data_limite < hoje
  // Valor base (sem bônus de Jornada nem perdas por atraso, que o motor calcula à parte).
  const passos = t.passos ?? []
  const xp = passos.length ? ganhoDosPassos(passos).xp : v5 ? XP_POR_PESO[t.peso ?? 2] : XP_PRAZO[t.prazo] + (t.prioridade === 1 ? 5 : 0)
  const quando = t.data_limite
    ? `${t.data_limite === hoje ? 'Hoje' : dataBonita(deIsoDia(t.data_limite))}${t.hora ? ` às ${t.hora.slice(0, 5)}` : ''}`
    : 'Sem data'

  return (
    <Modal aberto aoFechar={aoFechar} titulo="TAREFA">
      <div className="resumo-tarefa">
        <div className="resumo-cabeca">
          <h3>{t.titulo}</h3>
          <button className="btn-lapis" onClick={aoEditar} aria-label={`Editar ${t.titulo}`} title="Editar">✎</button>
        </div>
        <div className="pilulas">
          {etq && <span className="badge-etq" style={{ borderColor: etq.cor, color: etq.cor }}>{etq.nome}</span>}
          <span className={`badge-prazo ${t.prazo}`}>{NOME_PRAZO[t.prazo]}</span>
          <span className="resumo-prio">{'!'.repeat(4 - t.prioridade)} Prioridade {PRIO[t.prioridade].toLowerCase()}</span>
        </div>
        <dl className="resumo-dados">
          <dt>📅 Quando</dt><dd className={atrasada ? 'alerta-estoque' : ''}>{atrasada ? '⚠ ' : ''}{quando}</dd>
          {t.duracao_min ? <><dt>⏱ Duração</dt><dd>{textoDuracao(t.duracao_min)}</dd></> : null}
          {t.repete && <><dt>🔁 Repete</dt><dd>{textoRepete(t.repete, t.repete_dias)}</dd></>}
          <dt>★ Vale</dt><dd>+{xp} XP{passos.length ? ` (soma de ${passos.length} passos)` : v5 ? ` · ${PESO_NOME[t.peso ?? 2]}` : ''} · {ALVO[t.energia]}</dd>
          {v5 && !passos.length && <><dt>⚡ Gasta</dt><dd>{textoGasto(t.energia, t.esforco ?? 2)} · esforço {ESFORCO_NOME[t.esforco ?? 2].toLowerCase()}</dd></>}
          {t.concluida_em && <><dt>✔ Feita</dt><dd>{dataBonita(new Date(t.feito_em ?? t.concluida_em))}</dd></>}
        </dl>
        {passos.length > 0 && (
          <div className="resumo-passos">
            <strong>📋 Passo a passo · {passos.filter((x) => x.feito_em).length}/{passos.length}</strong>
            <ListaPassos t={t} />
          </div>
        )}
        {t.notas && <p className="resumo-notas">💬 {t.notas}</p>}
        <BotaoNotaDaTarefa t={t} antesDeAbrir={aoFechar} />
        {t.cronometro && !!t.duracao_min && !t.concluida_em && <PainelCronometro t={t} />}
        <button className="btn btn-principal" onClick={async () => { await store.alternarTarefa(t.id); aoFechar() }}>
          {t.concluida_em ? '↺ REABRIR' : passos.length ? '✔ CONCLUIR TUDO' : '✔ CONCLUIR'}
        </button>
      </div>
    </Modal>
  )
}

/** Cronômetro regressivo da tarefa: só lembrete, não conta pontos. */
function PainelCronometro({ t }: { t: Tarefa }) {
  const c = useCronometro(t.id)
  const agora = useAgora(!!c?.fim)
  const min = t.duracao_min ?? 0
  if (!c) {
    return (
      <button className="btn btn-cronometro" onClick={() => iniciarCronometro(t.id, t.titulo, min)}>
        ▶ INICIAR CRONÔMETRO · {textoDuracao(min)}
      </button>
    )
  }
  const resta = c.fim ? c.fim - agora : c.restante!
  const acabou = !!c.fim && resta <= 0
  return (
    <div className={`cronometro ${acabou ? 'acabou' : ''}`} role="timer" aria-live="off">
      <span className="cronometro-tempo">{acabou ? '⏰ 00:00' : `${c.fim ? '⏱' : '⏸'} ${textoContagem(resta)}`}</span>
      <small>{acabou ? 'Tempo esgotado! Já terminou ou ficou pronto?' : c.fim ? 'Rodando. Te aviso quando acabar.' : 'Pausado.'}</small>
      <div className="cronometro-botoes">
        {!acabou && (c.fim
          ? <button className="btn" onClick={() => pausarCronometro(t.id)}>⏸ Pausar</button>
          : <button className="btn" onClick={() => retomarCronometro(t.id, t.titulo)}>▶ Retomar</button>)}
        <button className="btn" onClick={() => cancelarCronometro(t.id)}>{acabou ? '✓ Fechar' : '✕ Cancelar'}</button>
      </div>
    </div>
  )
}
