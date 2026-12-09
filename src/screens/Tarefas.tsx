import { useState } from 'react'
import { useStore } from '../lib/store'
import type { Energia, Missao, Prazo, Tarefa } from '../lib/types'
import { DIAS_CURTOS, isoDia } from '../lib/dates'
import { rotinaDoDia } from '../lib/game'
import { Caixa, Check, Modal, Vazio } from '../components/ui'
import { MissaoForm } from './Formularios'

const PRAZOS: { id: Prazo; nome: string; desc: string; xp: number }[] = [
  { id: 'curto', nome: 'Curto', desc: 'Hoje ou nos próximos dias', xp: 10 },
  { id: 'medio', nome: 'Médio', desc: 'Nas próximas semanas', xp: 25 },
  { id: 'longo', nome: 'Longo', desc: 'Meses: projetos e metas grandes', xp: 50 },
]
const PRIO = { 1: 'Alta', 2: 'Média', 3: 'Baixa' } as const

type Aba = Prazo | 'habitos'

export function Tarefas() {
  const { tarefas, missoes, conclusoes, alternarTarefa, alternarMissao } = useStore()
  const [aba, setAba] = useState<Aba>('curto')
  const [editando, setEditando] = useState<Tarefa | null | 'novo'>(null)
  const [editHabito, setEditHabito] = useState<Missao | null | 'novo'>(null)
  const hoje = isoDia()

  const lista = tarefas.filter((t) => t.prazo === aba)
  const pendentes = lista.filter((t) => !t.concluida_em)
    .sort((a, b) => a.prioridade - b.prioridade || (a.data_limite ?? '9999').localeCompare(b.data_limite ?? '9999'))
  const feitas = lista.filter((t) => t.concluida_em).sort((a, b) => b.concluida_em!.localeCompare(a.concluida_em!))
  const habitos = missoes.filter((m) => m.tipo === 'rotina')
  const feitosHoje = new Set(conclusoes.filter((c) => c.dia === hoje && c.missao_id).map((c) => c.missao_id))

  return (
    <div className="tela">
      <header className="topo">
        <h1>TAREFAS</h1>
        <p className="sub">O que precisa ser feito, separado por prazo.</p>
      </header>

      <div className="segmentos abas">
        {PRAZOS.map((p) => (
          <button key={p.id} className={aba === p.id ? 'on' : ''} onClick={() => setAba(p.id)}>
            {p.nome}<small>{tarefas.filter((t) => t.prazo === p.id && !t.concluida_em).length}</small>
          </button>
        ))}
        <button className={aba === 'habitos' ? 'on' : ''} onClick={() => setAba('habitos')}>Hábitos<small>{habitos.length}</small></button>
      </div>

      {aba !== 'habitos' ? (
        <>
          <Caixa titulo={`${PRAZOS.find((p) => p.id === aba)!.nome.toUpperCase()} PRAZO`}>
            <p className="sub-claro" style={{ marginTop: -4 }}>{PRAZOS.find((p) => p.id === aba)!.desc} · +{PRAZOS.find((p) => p.id === aba)!.xp} XP{aba === 'longo' ? ' e +25% XP por 24h' : ''}</p>
            {pendentes.length === 0 ? <Vazio>Nada aqui. Toque em <b>+</b> para anotar.</Vazio> : (
              <ul className="lista">
                {pendentes.map((t) => {
                  const atrasada = t.data_limite && t.data_limite < hoje
                  return (
                    <li key={t.id} className="item">
                      <span className={`prio p${t.prioridade}`} title={`Prioridade ${PRIO[t.prioridade]}`}>{'!'.repeat(4 - t.prioridade)}</span>
                      <button className="item-corpo" onClick={() => setEditando(t)}>
                        <span className="item-titulo">{t.titulo}</span>
                        <small>
                          {PRIO[t.prioridade]}
                          {t.data_limite && <span className={atrasada ? 'alerta-estoque' : ''}> · {atrasada ? '⚠ ' : ''}até {t.data_limite.slice(8, 10)}/{t.data_limite.slice(5, 7)}</span>}
                          {t.notas && ' · 📝'}
                        </small>
                      </button>
                      <Check marcado={false} rotulo={`Concluir ${t.titulo}`} aoClicar={() => alternarTarefa(t.id)} />
                    </li>
                  )
                })}
              </ul>
            )}
          </Caixa>
          {feitas.length > 0 && (
            <details className="caixa historico">
              <summary>Concluídas ({feitas.length})</summary>
              <ul className="lista">
                {feitas.slice(0, 30).map((t) => (
                  <li key={t.id} className="item feito">
                    <span className="item-titulo">{t.titulo}<small> · +{t.xp} XP</small></span>
                    <Check marcado rotulo={`Reabrir ${t.titulo}`} aoClicar={() => alternarTarefa(t.id)} />
                  </li>
                ))}
              </ul>
            </details>
          )}
          <button className="fab" onClick={() => setEditando('novo')} aria-label="Nova tarefa">+</button>
        </>
      ) : (
        <>
          <Caixa titulo="HÁBITOS EXTRAS">
            <p className="sub-claro" style={{ marginTop: -4 }}>Além das rotinas fixas, crie hábitos seus que se repetem (ex.: ler 10 páginas, estudar inglês).</p>
            {habitos.length === 0 ? <Vazio>Nenhum hábito extra. Toque em <b>+</b>.</Vazio> : (
              <ul className="lista">
                {habitos.map((m) => (
                  <li key={m.id} className={`item ${feitosHoje.has(m.id) ? 'feito' : ''}`}>
                    <span className={`tag ${m.energia}`}>{m.energia === 'hp' ? '♥' : '✦'}</span>
                    <button className="item-corpo" onClick={() => setEditHabito(m)}>
                      <span className="item-titulo">{m.titulo}</span>
                      <small>{m.dias.length ? m.dias.map((d) => DIAS_CURTOS[d]).join(' ') : 'todo dia'}{m.horario ? ` · ${m.horario.slice(0, 5)}` : ''}</small>
                    </button>
                    {rotinaDoDia(m, hoje) && <Check marcado={feitosHoje.has(m.id)} rotulo={`Concluir ${m.titulo}`} aoClicar={() => alternarMissao(m.id, hoje)} />}
                  </li>
                ))}
              </ul>
            )}
          </Caixa>
          <button className="fab" onClick={() => setEditHabito('novo')} aria-label="Novo hábito">+</button>
        </>
      )}

      {editando && <TarefaForm tarefa={editando === 'novo' ? null : editando} prazoInicial={aba === 'habitos' ? 'curto' : aba} aoFechar={() => setEditando(null)} />}
      {editHabito && <MissaoForm missao={editHabito === 'novo' ? null : editHabito} tipoInicial="rotina" aoFechar={() => setEditHabito(null)} />}
    </div>
  )
}

function TarefaForm({ tarefa, prazoInicial, aoFechar }: { tarefa: Tarefa | null; prazoInicial: Prazo; aoFechar: () => void }) {
  const { salvarTarefa, apagarTarefa } = useStore()
  const [titulo, setTitulo] = useState(tarefa?.titulo ?? '')
  const [prazo, setPrazo] = useState<Prazo>(tarefa?.prazo ?? prazoInicial)
  const [prio, setPrio] = useState<1 | 2 | 3>(tarefa?.prioridade ?? 2)
  const [data, setData] = useState(tarefa?.data_limite ?? '')
  const [energia, setEnergia] = useState<Energia>(tarefa?.energia ?? 'mp')
  const [notas, setNotas] = useState(tarefa?.notas ?? '')
  const [ocupado, setOcupado] = useState(false)

  async function salvar() {
    if (!titulo.trim()) return
    setOcupado(true)
    try {
      await salvarTarefa({ id: tarefa?.id, titulo: titulo.trim(), prazo, prioridade: prio, data_limite: data || null, energia, notas: notas.trim() || null })
      aoFechar()
    } finally { setOcupado(false) }
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={tarefa ? 'EDITAR TAREFA' : 'NOVA TAREFA'}>
      <div className="form">
        <label>O que precisa ser feito?<input autoFocus maxLength={140} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Marcar dentista" /></label>
        <div className="campo">
          <span>Prazo</span>
          <div className="segmentos">
            {PRAZOS.map((p) => <button key={p.id} className={prazo === p.id ? 'on' : ''} onClick={() => setPrazo(p.id)}>{p.nome}<br /><small>+{p.xp} XP</small></button>)}
          </div>
        </div>
        <div className="campo">
          <span>Prioridade</span>
          <div className="segmentos">
            {([1, 2, 3] as const).map((n) => <button key={n} className={prio === n ? `on prio-on p${n}` : ''} onClick={() => setPrio(n)}>{'!'.repeat(4 - n)} {PRIO[n]}</button>)}
          </div>
          {prio === 1 && <small>Alta prioridade: +5 XP extra.</small>}
        </div>
        <label>Data limite (opcional)<input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        <div className="campo">
          <span>Recupera</span>
          <div className="segmentos">
            <button className={energia === 'hp' ? 'on hp' : ''} onClick={() => setEnergia('hp')}>♥ HP · corpo</button>
            <button className={energia === 'mp' ? 'on mp' : ''} onClick={() => setEnergia('mp')}>✦ MP · mente</button>
          </div>
        </div>
        <label>Notas (opcional)<textarea rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>
        <button className="btn btn-principal" disabled={!titulo.trim() || ocupado} onClick={salvar}>▶ SALVAR</button>
        {tarefa && <button className="btn btn-perigo" onClick={async () => { if (confirm(`Apagar "${tarefa.titulo}"? O XP dela também sai.`)) { await apagarTarefa(tarefa.id); aoFechar() } }}>Apagar tarefa</button>}
      </div>
    </Modal>
  )
}
