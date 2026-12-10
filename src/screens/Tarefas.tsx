import { useEffect, useState } from 'react'
import { aoReceberAcao } from '../lib/ponte'
import { useStore } from '../lib/store'
import type { Alvo, Missao, Peso, Prazo, Repete, Tarefa } from '../lib/types'
import { conflitosEm } from '../lib/agenda'
import { SeletorAlvo, SeletorDuracao, SeletorPeso, SeletorRepete } from '../components/Campos'
import { motorLigado } from '../lib/motorApp'
import { DIAS_CURTOS, deIsoDia, hora as hora2, isoDia, somaDias } from '../lib/dates'
import { textoDuracao, textoRepete } from '../lib/repete'
import { rotinaDoDia } from '../lib/game'
import { Caixa, Check, Modal, Vazio } from '../components/ui'
import { MissaoForm } from './Formularios'

const PRAZOS: { id: Prazo; nome: string; desc: string; xp: number }[] = [
  { id: 'curto', nome: 'Curto', desc: 'Hoje ou nos próximos dias', xp: 10 },
  { id: 'medio', nome: 'Médio', desc: 'Nas próximas semanas', xp: 25 },
  { id: 'longo', nome: 'Longo', desc: 'Meses: projetos e metas grandes', xp: 50 },
]
const PRIO = { 1: 'Alta', 2: 'Média', 3: 'Baixa' } as const

export function Tarefas() {
  const { tarefas, missoes, conclusoes, alternarTarefa, alternarMissao } = useStore()
  const [aba, setAba] = useState<'tarefas' | 'habitos'>('tarefas')
  const [busca, setBusca] = useState('')
  const [prazo, setPrazo] = useState<Prazo | 'todas'>('todas')
  const [filtros, setFiltros] = useState<Filtro[]>([])
  const [editando, setEditando] = useState<Tarefa | null | 'novo'>(null)
  useEffect(() => aoReceberAcao('nova_tarefa', () => { setAba('tarefas'); setEditando('novo') }), [])
  useEffect(() => aoReceberAcao('tarefa:', (id) => { const t = tarefas.find((x) => x.id === id); if (t) { setAba('tarefas'); setEditando(t) } }), [tarefas])
  const [editHabito, setEditHabito] = useState<Missao | null | 'novo'>(null)
  const hoje = isoDia()

  const termo = normal(busca.trim())
  const passa = (t: Tarefa) =>
    (prazo === 'todas' || t.prazo === prazo) &&
    (!termo || normal(t.titulo + ' ' + (t.notas ?? '')).includes(termo)) &&
    filtros.every((f) => FILTROS.find((x) => x.id === f)!.teste(t, hoje))
  const pendentesTodas = tarefas.filter((t) => !t.concluida_em)
  const pendentes = pendentesTodas.filter(passa).sort(ordem)
  const feitas = tarefas.filter((t) => t.concluida_em && passa(t)).sort((a, b) => b.concluida_em!.localeCompare(a.concluida_em!))
  const grupos = agrupar(pendentes, hoje)
  const temFiltro = !!termo || prazo !== 'todas' || filtros.length > 0

  const habitos = missoes.filter((m) => m.tipo === 'rotina')
  const feitosHoje = new Set(conclusoes.filter((c) => c.dia === hoje && c.missao_id).map((c) => c.missao_id))
  const alterna = (f: Filtro) => setFiltros((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))

  return (
    <div className="tela">
      <header className="topo">
        <h1>TAREFAS</h1>
        <p className="sub">{aba === 'tarefas' ? `${pendentesTodas.length} pendentes` : 'Hábitos que se repetem'}</p>
      </header>

      <div className="segmentos abas">
        <button className={aba === 'tarefas' ? 'on' : ''} onClick={() => setAba('tarefas')}>📜 Tarefas<small>{pendentesTodas.length}</small></button>
        <button className={aba === 'habitos' ? 'on' : ''} onClick={() => setAba('habitos')}>⚔ Hábitos<small>{habitos.length}</small></button>
      </div>

      {aba === 'tarefas' ? (
        <>
          <div className="busca">
            <span aria-hidden>🔍</span>
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar tarefa ou nota…" aria-label="Procurar tarefa" />
            {busca && <button onClick={() => setBusca('')} aria-label="Limpar busca">✕</button>}
          </div>
          <div className="pilulas rolavel">
            {(['todas', ...PRAZOS.map((p) => p.id)] as const).map((p) => (
              <button key={p} className={`pilula ${prazo === p ? 'on' : ''}`} onClick={() => setPrazo(p)}>
                {p === 'todas' ? 'Todas' : PRAZOS.find((x) => x.id === p)!.nome + ' prazo'}
                <small>{p === 'todas' ? pendentesTodas.length : pendentesTodas.filter((t) => t.prazo === p).length}</small>
              </button>
            ))}
          </div>
          <div className="pilulas rolavel">
            {FILTROS.map((f) => (
              <button key={f.id} className={`pilula mini ${filtros.includes(f.id) ? 'on' : ''}`} onClick={() => alterna(f.id)}>{f.nome}</button>
            ))}
          </div>
          {temFiltro && (
            <p className="sub-claro filtro-info">
              Mostrando {pendentes.length} de {pendentesTodas.length}
              <button className="btn-inline" onClick={() => { setBusca(''); setPrazo('todas'); setFiltros([]) }}>limpar filtros</button>
            </p>
          )}

          {pendentes.length === 0 ? (
            <Caixa><Vazio>{temFiltro ? 'Nada encontrado com esses filtros.' : <>Nada pendente. Toque em <b>+</b> para anotar.</>}</Vazio></Caixa>
          ) : grupos.map((g) => (
            <Caixa key={g.nome} titulo={`${g.nome} (${g.itens.length})`} className={g.classe}>
              <ul className="lista">
                {g.itens.map((t) => <LinhaTarefa key={t.id} t={t} hoje={hoje} aoAbrir={() => setEditando(t)} aoMarcar={() => alternarTarefa(t.id)} />)}
              </ul>
            </Caixa>
          ))}

          {feitas.length > 0 && (
            <details className="caixa historico">
              <summary>Concluídas ({feitas.length})</summary>
              <ul className="lista">
                {feitas.slice(0, 50).map((t) => (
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
                    <span className={`tag ${m.energia}`}>{m.energia === 'hp' ? '♥' : m.energia === 'ambos' ? '♥✦' : '✦'}</span>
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

      {editando && <TarefaForm tarefa={editando === 'novo' ? null : editando} prazoInicial={prazo === 'todas' ? 'curto' : prazo} aoFechar={() => setEditando(null)} />}
      {editHabito && <MissaoForm missao={editHabito === 'novo' ? null : editHabito} tipoInicial="rotina" aoFechar={() => setEditHabito(null)} />}
    </div>
  )
}

type Filtro = 'alta' | 'atrasadas' | 'hoje' | 'semana' | 'horario' | 'recorrentes' | 'semdata'
const FILTROS: { id: Filtro; nome: string; teste: (t: Tarefa, hoje: string) => boolean }[] = [
  { id: 'alta', nome: '!!! Alta', teste: (t) => t.prioridade === 1 },
  { id: 'atrasadas', nome: '⚠ Atrasadas', teste: (t, h) => !!t.data_limite && t.data_limite < h },
  { id: 'hoje', nome: '📅 Hoje', teste: (t, h) => t.data_limite === h },
  { id: 'semana', nome: '🗓 7 dias', teste: (t, h) => !!t.data_limite && t.data_limite >= h && t.data_limite <= isoDia(somaDias(deIsoDia(h), 7)) },
  { id: 'horario', nome: '⏰ Com horário', teste: (t) => !!t.hora },
  { id: 'recorrentes', nome: '🔁 Repetem', teste: (t) => !!t.repete },
  { id: 'semdata', nome: '∅ Sem data', teste: (t) => !t.data_limite },
]

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function ordem(a: Tarefa, b: Tarefa) {
  const da = (a.data_limite ?? '9999') + (a.hora ?? '99'), db = (b.data_limite ?? '9999') + (b.hora ?? '99')
  return da.localeCompare(db) || a.prioridade - b.prioridade || a.titulo.localeCompare(b.titulo)
}

function agrupar(lista: Tarefa[], hoje: string) {
  const amanha = isoDia(somaDias(deIsoDia(hoje), 1))
  const semana = isoDia(somaDias(deIsoDia(hoje), 7))
  const g = [
    { nome: '⚠ ATRASADAS', classe: 'grupo-atrasadas', itens: [] as Tarefa[] },
    { nome: 'HOJE', classe: 'grupo-hoje', itens: [] as Tarefa[] },
    { nome: 'AMANHÃ', classe: '', itens: [] as Tarefa[] },
    { nome: 'PRÓXIMOS 7 DIAS', classe: '', itens: [] as Tarefa[] },
    { nome: 'MAIS PRA FRENTE', classe: '', itens: [] as Tarefa[] },
    { nome: 'SEM DATA', classe: '', itens: [] as Tarefa[] },
  ]
  for (const t of lista) {
    const d = t.data_limite
    const i = !d ? 5 : d < hoje ? 0 : d === hoje ? 1 : d === amanha ? 2 : d <= semana ? 3 : 4
    g[i].itens.push(t)
  }
  // Sem data: prioridade primeiro
  g[5].itens.sort((a, b) => a.prioridade - b.prioridade || a.titulo.localeCompare(b.titulo))
  return g.filter((x) => x.itens.length)
}

function LinhaTarefa({ t, hoje, aoAbrir, aoMarcar }: { t: Tarefa; hoje: string; aoAbrir: () => void; aoMarcar: () => void }) {
  const atrasada = t.data_limite && t.data_limite < hoje
  const p = PRAZOS.find((x) => x.id === t.prazo)!
  return (
    <li className="item">
      <span className={`prio p${t.prioridade}`} title={`Prioridade ${PRIO[t.prioridade]}`}>{'!'.repeat(4 - t.prioridade)}</span>
      <button className="item-corpo" onClick={aoAbrir}>
        <span className="item-titulo">{t.titulo}</span>
        <small>
          <span className={`badge-prazo ${t.prazo}`}>{p.nome}</span>
          {t.data_limite && <span className={atrasada ? 'alerta-estoque' : ''}> {atrasada ? '⚠ ' : ''}{t.data_limite.slice(8, 10)}/{t.data_limite.slice(5, 7)}</span>}
          {t.hora && ` · ${t.hora.slice(0, 5)}`}
          {t.duracao_min ? ` · ⏱${textoDuracao(t.duracao_min)}` : ''}
          {t.repete && ` · 🔁 ${textoRepete(t.repete, t.repete_dias)}`}
          {t.notas && ' · 📝'}
        </small>
      </button>
      <Check marcado={false} rotulo={`Concluir ${t.titulo}`} aoClicar={aoMarcar} />
    </li>
  )
}

export function TarefaForm({ tarefa, prazoInicial, aoFechar }: { tarefa: Tarefa | null; prazoInicial: Prazo; aoFechar: () => void }) {
  const store = useStore()
  const { salvarTarefa, apagarTarefa, avisar } = store
  const [titulo, setTitulo] = useState(tarefa?.titulo ?? '')
  const [prazo, setPrazo] = useState<Prazo>(tarefa?.prazo ?? prazoInicial)
  const [prio, setPrio] = useState<1 | 2 | 3>(tarefa?.prioridade ?? 2)
  const [data, setData] = useState(tarefa?.data_limite ?? '')
  const [hora, setHora] = useState(tarefa?.hora?.slice(0, 5) ?? '')
  const [dur, setDur] = useState(tarefa?.duracao_min ?? 0)
  const [repete, setRepete] = useState<Repete>(tarefa?.repete ?? null)
  const [dias, setDias] = useState<number[]>(tarefa?.repete_dias ?? [])
  const [energia, setEnergia] = useState<Alvo>(tarefa?.energia ?? 'mp')
  const v5 = motorLigado(store.heroi?.config)
  const [peso, setPeso] = useState<Peso>(tarefa?.peso ?? 2)
  const [tol, setTol] = useState(tarefa?.tolerancia_min ?? 60)
  const [notas, setNotas] = useState(tarefa?.notas ?? '')
  const [ocupado, setOcupado] = useState(false)

  async function salvar() {
    if (!titulo.trim()) return
    setOcupado(true)
    try {
      // Repete sem data: começa hoje
      const dataFinal = data || (repete ? isoDia() : '')
      await salvarTarefa({
        id: tarefa?.id, titulo: titulo.trim(), prazo, prioridade: prio, data_limite: dataFinal || null, energia, notas: notas.trim() || null,
        hora: dataFinal && hora ? hora : null, duracao_min: dur || null, repete, repete_dias: repete === 'dias' ? dias : [],
        ...(v5 ? { peso, tolerancia_min: tol } : {}),
      })
      if (dataFinal && hora) {
        const [hh, mm] = hora.split(':').map(Number)
        const b = deIsoDia(dataFinal)
        const ini = new Date(b.getFullYear(), b.getMonth(), b.getDate(), hh, mm)
        const c = conflitosEm(dataFinal, ini, new Date(ini.getTime() + dur * 60_000), tarefa?.id, store)
        if (c.length) avisar(`⚠ Horário cruza com: ${c.map((x) => `${x.titulo} (${hora2(x.inicio)}–${hora2(x.fim)})`).join(', ')}. Salvei mesmo assim.`, 6000)
      }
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
        <div className="linha">
          <label>Data (opcional)<input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
          <label>Hora (opcional)<input type="time" value={hora} disabled={!data && !repete} onChange={(e) => setHora(e.target.value)} /></label>
        </div>
        {(data || repete) && hora ? <small className="dica">📅 Vai aparecer no calendário.</small> : !data && !repete ? <small className="dica">Escolha uma data para poder pôr hora.</small> : null}
        <SeletorDuracao minutos={dur} aoMudar={setDur} horaInicio={hora || undefined} opcional />
        <SeletorRepete repete={repete} dias={dias} aoMudar={(r, d) => { setRepete(r); setDias(d) }} />
        {repete && <small className="dica">🔁 Ao concluir, você ganha o XP e a próxima já aparece{repete === 'quinzenal' ? ' (a cada 2 semanas, mesmo dia da semana)' : ''}.{!data ? ' Começa hoje.' : ''}</small>}
        {v5 ? (
          <>
            <SeletorAlvo alvo={energia} aoMudar={setEnergia} />
            {(data || repete) && <SeletorPeso peso={peso} tolerancia={tol} temHorario={!!hora} aoMudar={(p, t) => { setPeso(p); setTol(t) }} />}
          </>
        ) : (
          <div className="campo">
            <span>Recupera</span>
            <div className="segmentos">
              <button className={energia === 'hp' ? 'on hp' : ''} onClick={() => setEnergia('hp')}>♥ HP · corpo</button>
              <button className={energia === 'mp' ? 'on mp' : ''} onClick={() => setEnergia('mp')}>✦ MP · mente</button>
            </div>
          </div>
        )}
        <label>Notas (opcional)<textarea rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>
        <button className="btn btn-principal" disabled={!titulo.trim() || ocupado} onClick={salvar}>▶ SALVAR</button>
        {tarefa && <button className="btn btn-perigo" onClick={async () => { if (confirm(`Apagar "${tarefa.titulo}"? O XP dela também sai.`)) { await apagarTarefa(tarefa.id); aoFechar() } }}>Apagar tarefa</button>}
      </div>
    </Modal>
  )
}
