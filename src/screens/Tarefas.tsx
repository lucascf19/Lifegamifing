import { Custo } from '../components/Custo'
import { useEffect, useState, type PointerEvent as PE } from 'react'
import { aoReceberAcao } from '../lib/ponte'
import { useStore } from '../lib/store'
import type { Alvo, Etiqueta, Missao, PassoRascunho, Peso, Prazo, Repete, Tarefa } from '../lib/types'
import { PESO_NOME, XP_POR_PESO, ganhoDosPassos } from '../lib/motor'
import { conflitosEm } from '../lib/agenda'
import { SeletorAlvo, SeletorDuracao, SeletorGasto, SeletorPeso, SeletorRepete, SeletorTipo, useTipo } from '../components/Campos'
import { useAlertaExcesso } from '../lib/useMotor'
import { perfilDe, toleranciaPadrao } from '../lib/classes'
import { motorLigado } from '../lib/motorApp'
import { DIAS_CURTOS, deIsoDia, hora as hora2, isoDia, somaDias } from '../lib/dates'
import { textoDuracao, textoRepete } from '../lib/repete'
import { rotinaDoDia } from '../lib/game'
import { Caixa, Check, Modal, Vazio } from '../components/ui'
import { MissaoForm } from './Formularios'
import { NovoItem } from './NovoItem'
import { TarefaAberta } from './ResumoTarefa'
import { AtalhoNota, CampoNota } from './Notas'
import { useNotas } from '../lib/notas'
import { compararTarefas, idsDoMesmoDia, moverNaLista } from '../lib/ordemTarefas'
import { vibrar } from '../lib/vibrar'
import { INTERVALOS_PASSO, proximoAlarmePasso, textoContagem, textoIntervalo } from '../lib/passos'
import { useAgora, useCronometro } from '../lib/cronometro'

const PRAZOS: { id: Prazo; nome: string; desc: string; xp: number }[] = [
  { id: 'curto', nome: 'Curto', desc: 'Hoje ou nos próximos dias', xp: 10 },
  { id: 'medio', nome: 'Médio', desc: 'Nas próximas semanas', xp: 25 },
  { id: 'longo', nome: 'Longo', desc: 'Meses: projetos e metas grandes', xp: 50 },
]
const PRIO = { 1: 'Alta', 2: 'Média', 3: 'Baixa' } as const

export function Tarefas() {
  const { tarefas, missoes, conclusoes, etiquetas, alternarTarefa, alternarMissao, ordenarTarefas } = useStore()
  const [pasta, setPasta] = useState<Pasta>('todas')
  const [gaveta, setGaveta] = useState(false)
  const [novo, setNovo] = useState(false)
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
    (pasta === 'todas' || (pasta === 'sem' ? !t.etiqueta_id : t.etiqueta_id === pasta)) &&
    (!termo || normal(t.titulo + ' ' + (t.notas ?? '')).includes(termo)) &&
    filtros.every((f) => FILTROS.find((x) => x.id === f)!.teste(t, hoje))
  const pendentesTodas = tarefas.filter((t) => !t.concluida_em)
  const ordenadas = pendentesTodas.filter(passa).sort(compararTarefas)
  const feitas = tarefas.filter((t) => t.concluida_em && passa(t)).sort((a, b) => b.concluida_em!.localeCompare(a.concluida_em!))
  const temFiltro = !!termo || prazo !== 'todas' || filtros.length > 0 || pasta !== 'todas'
  // Arrastar (segurar no ⋮⋮): a lista local muda ao vivo; ao soltar, grava a ordem do dia.
  const [arrastando, setArrastando] = useState<string | null>(null)
  const [local, setLocal] = useState<Tarefa[] | null>(null)
  const pendentes = local ?? ordenadas
  const grupos = agrupar(pendentes, hoje)
  const pegar = (e: PE, t: Tarefa) => {
    e.preventDefault()
    const inicial = ordenadas
    let lista = inicial
    setArrastando(t.id); setLocal(inicial)
    vibrar('media')
    // Ouve na janela: a linha muda de lugar no meio do arrasto e não pode perder o dedo.
    const mover = (ev: PointerEvent) => {
      ev.preventDefault()
      if (ev.clientY < 90) window.scrollBy(0, -12)
      else if (ev.clientY > window.innerHeight - 140) window.scrollBy(0, 12)
      const alvo = (document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-tid]') as HTMLElement | null)?.dataset.tid
      if (!alvo || alvo === t.id) return
      const nova = moverNaLista(lista, t.id, alvo)
      if (nova !== lista) { lista = nova; setLocal(nova); vibrar('leve') }
    }
    const soltar = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
      setArrastando(null); setLocal(null)
      const novos = idsDoMesmoDia(lista, t.id)
      if (novos.join() !== idsDoMesmoDia(inicial, t.id).join()) ordenarTarefas(novos)
    }
    window.addEventListener('pointermove', mover, { passive: false })
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
  }
  const etq = (id: string | null | undefined) => etiquetas.find((e) => e.id === id)
  const pastaAtual = pasta === 'todas' ? null : pasta === 'sem' ? { nome: 'Sem etiqueta', cor: '#999999' } : etq(pasta)
  const limpar = () => { setBusca(''); setPrazo('todas'); setFiltros([]); setPasta('todas') }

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
          <div className="busca-linha">
            <button className={`btn-gaveta ${pasta !== 'todas' || prazo !== 'todas' || filtros.length ? 'ativo' : ''}`} onClick={() => setGaveta(true)} aria-label="Etiquetas e filtros">⋮</button>
            <div className="busca">
              <span aria-hidden>🔍</span>
              <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar tarefa ou nota…" aria-label="Procurar tarefa" />
              {busca && <button onClick={() => setBusca('')} aria-label="Limpar busca">✕</button>}
            </div>
          </div>
          {(pastaAtual || prazo !== 'todas' || filtros.length > 0) && (
            <div className="pilulas rolavel ativos">
              {pastaAtual && <button className="pilula on etq" onClick={() => setPasta('todas')}><i style={{ background: pastaAtual.cor }} />{pastaAtual.nome} ✕</button>}
              {prazo !== 'todas' && <button className="pilula mini on" onClick={() => setPrazo('todas')}>{PRAZOS.find((x) => x.id === prazo)!.nome} prazo ✕</button>}
              {filtros.map((f) => <button key={f} className="pilula mini on" onClick={() => alterna(f)}>{FILTROS.find((x) => x.id === f)!.nome} ✕</button>)}
            </div>
          )}
          {temFiltro && (
            <p className="sub-claro filtro-info">
              Mostrando {pendentes.length} de {pendentesTodas.length}
              <button className="btn-inline" onClick={limpar}>limpar filtros</button>
            </p>
          )}

          {pendentes.length === 0 ? (
            <Caixa><Vazio>{temFiltro ? 'Nada encontrado com esses filtros.' : <>Nada pendente. Toque em <b>+</b> para anotar.</>}</Vazio></Caixa>
          ) : (<>
          {!temFiltro && pendentes.length > 1 && <p className="sub-claro dica-ordem">Segure o ⋮⋮ e arraste para mudar a ordem dentro do mesmo dia.</p>}
          {grupos.map((g) => (
            <Caixa key={g.nome} titulo={`${g.nome} (${g.itens.length})`} className={g.classe}>
              <ul className="lista">
                {g.itens.map((t) => <LinhaTarefa key={t.id} t={t} hoje={hoje} etiqueta={pasta === 'todas' ? etq(t.etiqueta_id) : undefined} aoAbrir={() => setEditando(t)} aoMarcar={() => alternarTarefa(t.id)}
                  alca={temFiltro ? undefined : { arrastando: arrastando === t.id, onPointerDown: (e) => pegar(e, t) }} />)}
              </ul>
            </Caixa>
          ))}
          </>)}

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
          <button className="fab" onClick={() => setNovo(true)} aria-label="Criar tarefa, hábito ou evento">+</button>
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
                      <span className="item-titulo">{m.titulo}<Custo missao={m} /></span>
                      <small>{m.dias.length ? m.dias.map((d) => DIAS_CURTOS[d]).join(' ') : 'todo dia'}{m.horario ? ` · ${m.horario.slice(0, 5)}` : ''}</small>
                    </button>
                    {rotinaDoDia(m, hoje) && <Check marcado={feitosHoje.has(m.id)} rotulo={`Concluir ${m.titulo}`} aoClicar={() => alternarMissao(m.id, hoje)} />}
                  </li>
                ))}
              </ul>
            )}
          </Caixa>
          <button className="fab" onClick={() => setNovo(true)} aria-label="Criar tarefa, hábito ou evento">+</button>
        </>
      )}

      {editando && editando !== 'novo' && <TarefaAberta key={editando.id} tarefa={editando} aoFechar={() => setEditando(null)} />}
      {editando === 'novo' && <TarefaForm tarefa={null} prazoInicial={prazo === 'todas' ? 'curto' : prazo} etiquetaInicial={pasta !== 'todas' && pasta !== 'sem' ? pasta : null} aoFechar={() => setEditando(null)} />}
      {novo && <NovoItem prazo={prazo === 'todas' ? 'curto' : prazo} etiqueta={pasta !== 'todas' && pasta !== 'sem' ? pasta : null} aoFechar={() => setNovo(false)} />}
      {gaveta && (
        <Gaveta
          pasta={pasta} prazo={prazo} filtros={filtros} pendentes={pendentesTodas}
          aoPasta={(p) => { setPasta(p); setGaveta(false) }} aoPrazo={setPrazo} aoFiltro={alterna}
          aoLimpar={limpar} aoFechar={() => setGaveta(false)}
        />
      )}
      {editHabito && <MissaoForm missao={editHabito === 'novo' ? null : editHabito} tipoInicial="rotina" aoFechar={() => setEditHabito(null)} />}
    </div>
  )
}

type Pasta = 'todas' | 'sem' | string

/** Menu oculto à esquerda: ETIQUETAS (pastas) em cima, FILTROS embaixo, bem separados. */
function Gaveta({ pasta, prazo, filtros, pendentes, aoPasta, aoPrazo, aoFiltro, aoLimpar, aoFechar }: {
  pasta: Pasta; prazo: Prazo | 'todas'; filtros: Filtro[]; pendentes: Tarefa[]
  aoPasta: (p: Pasta) => void; aoPrazo: (p: Prazo | 'todas') => void; aoFiltro: (f: Filtro) => void
  aoLimpar: () => void; aoFechar: () => void
}) {
  const { etiquetas } = useStore()
  const [editar, setEditar] = useState<Etiqueta | 'nova' | null>(null)
  const conta = (f: (t: Tarefa) => boolean) => pendentes.filter(f).length
  const linha = (id: Pasta, nome: string, cor: string | null, n: number, e?: Etiqueta) => (
    <li key={id} className={`gaveta-pasta ${pasta === id ? 'on' : ''}`}>
      <button className="gaveta-pasta-nome" onClick={() => aoPasta(id)}>
        {cor ? <i style={{ background: cor }} /> : <span className="gaveta-ico">{id === 'todas' ? '📥' : '∅'}</span>}
        <span>{nome}</span><small>{n}</small>
      </button>
      {e && <button className="gaveta-editar" onClick={() => setEditar(e)} aria-label={`Editar etiqueta ${e.nome}`}>✎</button>}
    </li>
  )
  return (
    <div className="gaveta-fundo" onClick={aoFechar}>
      <aside className="gaveta" onClick={(e) => e.stopPropagation()} aria-label="Etiquetas e filtros">
        <div className="gaveta-topo">
          <button className="btn-gaveta" onClick={aoFechar} aria-label="Fechar">✕</button>
        </div>

        <section className="gaveta-secao">
          <h2>📁 ETIQUETAS</h2>
          <ul>
            {linha('todas', 'Todas', null, pendentes.length)}
            {etiquetas.map((e) => linha(e.id, e.nome, e.cor, conta((t) => t.etiqueta_id === e.id), e))}
            {linha('sem', 'Sem etiqueta', null, conta((t) => !t.etiqueta_id))}
          </ul>
          <button className="btn btn-link" onClick={() => setEditar('nova')}>＋ Nova etiqueta</button>
        </section>

        <section className="gaveta-secao filtros">
          <h2>⚙ FILTROS</h2>
          <small>Prazo</small>
          <div className="pilulas">
            {(['todas', ...PRAZOS.map((p) => p.id)] as const).map((p) => (
              <button key={p} className={`pilula mini ${prazo === p ? 'on' : ''}`} onClick={() => aoPrazo(p)}>
                {p === 'todas' ? 'Todos' : PRAZOS.find((x) => x.id === p)!.nome}
              </button>
            ))}
          </div>
          <small>Mostrar só</small>
          <div className="pilulas">
            {FILTROS.map((f) => <button key={f.id} className={`pilula mini ${filtros.includes(f.id) ? 'on' : ''}`} onClick={() => aoFiltro(f.id)}>{f.nome}</button>)}
          </div>
          <div className="gaveta-acoes">
            <button className="btn-inline" onClick={aoLimpar}>limpar tudo</button>
            <button className="btn btn-principal" onClick={aoFechar}>VER TAREFAS</button>
          </div>
        </section>
      </aside>
      {editar && <EtiquetaForm etiqueta={editar === 'nova' ? null : editar} aoFechar={() => setEditar(null)} aoApagar={() => pasta === (editar as Etiqueta).id && aoPasta('todas')} />}
    </div>
  )
}

export const CORES_ETIQUETA = ['#e53935', '#fb8c00', '#f2b400', '#3fae5a', '#00897b', '#3b8bd8', '#5e35b1', '#d81b60', '#6d4c41', '#546e7a']

function EtiquetaForm({ etiqueta, aoFechar, aoApagar }: { etiqueta: Etiqueta | null; aoFechar: () => void; aoApagar?: () => void }) {
  const { etiquetas, salvarEtiqueta, apagarEtiqueta } = useStore()
  const [nome, setNome] = useState(etiqueta?.nome ?? '')
  const [cor, setCor] = useState(etiqueta?.cor ?? CORES_ETIQUETA[etiquetas.length % CORES_ETIQUETA.length])
  return (
    <Modal aberto aoFechar={aoFechar} titulo={etiqueta ? 'EDITAR ETIQUETA' : 'NOVA ETIQUETA'}>
      <div className="form">
        <label>Nome<input autoFocus maxLength={30} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Casa, Trabalho, Contas" /></label>
        <div className="campo">
          <span>Cor</span>
          <div className="cores">
            {CORES_ETIQUETA.map((c) => <button key={c} type="button" className={`cor ${cor === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setCor(c)} aria-label={`Cor ${c}`} />)}
          </div>
        </div>
        <button className="btn btn-principal" disabled={!nome.trim()} onClick={async () => { await salvarEtiqueta({ id: etiqueta?.id, nome, cor, ordem: etiqueta?.ordem ?? etiquetas.length }); aoFechar() }}>▶ SALVAR</button>
        {etiqueta && (
          <button className="btn btn-perigo" onClick={async () => {
            if (!confirm(`Apagar a etiqueta "${etiqueta.nome}"? As tarefas continuam, só ficam sem etiqueta.`)) return
            await apagarEtiqueta(etiqueta.id); aoApagar?.(); aoFechar()
          }}>Apagar etiqueta</button>
        )}
      </div>
    </Modal>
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
  // A lista já chega ordenada (compararTarefas): dia, ordem manual, hora, prioridade.
  return g.filter((x) => x.itens.length)
}

type Alca = { arrastando: boolean; onPointerDown: (e: PE) => void }

function LinhaTarefa({ t, hoje, etiqueta, aoAbrir, aoMarcar, alca }: { t: Tarefa; hoje: string; etiqueta?: Etiqueta; aoAbrir: () => void; aoMarcar: () => void; alca?: Alca }) {
  const atrasada = t.data_limite && t.data_limite < hoje
  const p = PRAZOS.find((x) => x.id === t.prazo)!
  const [aberta, setAberta] = useState(false)
  const passos = t.passos ?? []
  const feitos = passos.filter((x) => x.feito_em).length
  return (
    <li className={`item ${passos.length ? 'com-passos' : ''} ${alca?.arrastando ? 'arrastando' : ''}`} data-tid={t.id}>
      {alca && <span className="alca" role="button" aria-label={`Arrastar ${t.titulo}`} onPointerDown={alca.onPointerDown}>⋮⋮</span>}
      <span className={`prio p${t.prioridade}`} title={`Prioridade ${PRIO[t.prioridade]}`}>{'!'.repeat(4 - t.prioridade)}</span>
      {passos.length > 0 && (
        <button className={`seta-passos ${aberta ? 'aberta' : ''}`} onClick={() => setAberta((x) => !x)} aria-expanded={aberta}
          aria-label={`${aberta ? 'Esconder' : 'Mostrar'} passos de ${t.titulo}`}>▸</button>
      )}
      <button className="item-corpo" onClick={aoAbrir}>
        <span className="item-titulo">{t.titulo}{!t.concluida_em && <Custo tarefa={t} />}</span>
        <small>
          {etiqueta && <span className="badge-etq" style={{ borderColor: etiqueta.cor, color: etiqueta.cor }}>{etiqueta.nome}</span>}
          <span className={`badge-prazo ${t.prazo}`}>{p.nome}</span>
          {t.data_limite && <span className={atrasada ? 'alerta-estoque' : ''}> {atrasada ? '⚠ ' : ''}{t.data_limite.slice(8, 10)}/{t.data_limite.slice(5, 7)}</span>}
          {t.hora && ` · ${t.hora.slice(0, 5)}`}
          {t.duracao_min ? ` · ⏱${textoDuracao(t.duracao_min)}` : ''}
          {t.repete && ` · 🔁 ${textoRepete(t.repete, t.repete_dias)}`}
          {passos.length > 0 && ` · 📋 ${feitos}/${passos.length}`}
          <ContagensTarefa t={t} />
          {t.notas && ' · 💬'}
        </small>
      </button>
      <AtalhoNota t={t} />
      <Check marcado={false} rotulo={passos.length ? `Concluir ${t.titulo} inteira (marca todos os passos)` : `Concluir ${t.titulo}`} aoClicar={aoMarcar} />
      {aberta && <ListaPassos t={t} />}
    </li>
  )
}

/** Passos de uma tarefa com check. Marcar o último conclui a tarefa. */
export function ListaPassos({ t }: { t: Tarefa }) {
  const { alternarPasso } = useStore()
  const alarme = proximoAlarmePasso(t)
  const agora = useAgora(!!alarme?.passo.cronometro)
  return (
    <ol className="lista-passos">
      {(t.passos ?? []).map((x) => (
        <li key={x.id} className={x.feito_em ? 'feito' : ''}>
          <span className="passo-titulo">
            {x.titulo}
            {alarme?.passo.id === x.id && (
              <small className={`passo-alarme-info ${alarme.quando.getTime() <= agora ? 'chegou' : ''}`}>
                {alarme.quando.getTime() <= agora ? ' ⏰ agora!'
                  : x.cronometro ? ` ⏰ em ${textoContagem(alarme.quando.getTime() - agora)}`
                    : ` ⏰ ${hora2(alarme.quando)}`}
              </small>
            )}
          </span>
          <small className={`passo-peso peso-${x.peso}`}>+{XP_POR_PESO[x.peso]}</small>
          <Check marcado={!!x.feito_em} rotulo={`${x.feito_em ? 'Desmarcar' : 'Marcar'} passo ${x.titulo}`} aoClicar={() => alternarPasso(x.id)} />
        </li>
      ))}
    </ol>
  )
}

export function TarefaForm({ tarefa, prazoInicial, etiquetaInicial = null, aoFechar }: { tarefa: Tarefa | null; prazoInicial: Prazo; etiquetaInicial?: string | null; aoFechar: () => void }) {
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
  const [gasto, setGasto] = useState<number>(tarefa?.gasto ?? 0)
  const [tol, setTol] = useState(tarefa?.tolerancia_min ?? toleranciaPadrao(perfilDe(store.heroi?.config)))
  // v6 etapas 3 e 5: tipo pelo título, gasta ou recupera, gasto sugerido pela classe.
  const tp = useTipo({ titulo, inicial: tarefa?.categoria, recuperaInicial: tarefa?.recupera, config: store.heroi?.config,
    alvo: energia, setAlvo: setEnergia, editando: !!tarefa, gasto, setGasto })
  const recupera = tp.recupera
  const excesso = useAlertaExcesso({ dia: data || (repete ? isoDia() : null), alvo: energia, gasto, recupera, ignorar: tarefa ? `tarefa:${tarefa.id}` : undefined })
  const [notas, setNotas] = useState(tarefa?.notas ?? '')
  const [cron, setCron] = useState(tarefa?.cronometro ?? false)
  const notasAtivas = useNotas().ativo
  const [notaId, setNotaId] = useState<string | null>(tarefa?.nota_id ?? null)
  const [etiqueta, setEtiqueta] = useState<string | null>(tarefa ? tarefa.etiqueta_id ?? null : etiquetaInicial)
  const [novaEtq, setNovaEtq] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  // v16: passo a passo
  const tinhaPassos = !!tarefa?.passos?.length
  const [comPassos, setComPassos] = useState(tinhaPassos)
  const [passos, setPassos] = useState<PassoRascunho[]>(() =>
    tarefa?.passos?.map((p) => ({ id: p.id, titulo: p.titulo, peso: p.peso, intervalo_min: p.intervalo_min, cronometro: p.cronometro })) ?? [])
  const passosValidos = passos.filter((p) => p.titulo.trim())
  const usaPassos = comPassos && passosValidos.length > 0
  const pesoFinal: Peso = usaPassos ? (Math.max(...passosValidos.map((p) => p.peso)) as Peso) : peso

  async function salvar() {
    if (!titulo.trim()) return
    setOcupado(true)
    try {
      // Repete sem data: começa hoje
      const dataFinal = data || (repete ? isoDia() : '')
      await salvarTarefa({
        id: tarefa?.id, titulo: titulo.trim(), prazo, prioridade: prio, data_limite: dataFinal || null, energia, notas: notas.trim() || null,
        hora: dataFinal && hora ? hora : null, duracao_min: dur || null, repete, repete_dias: repete === 'dias' ? dias : [],
        // Com passo a passo, o peso da tarefa é o maior entre os passos (avisos e "dia consistente" usam ele).
        ...(v5 || usaPassos ? { peso: pesoFinal, tolerancia_min: tol } : {}),
        ...(v5 ? { gasto, categoria: tp.tipo, recupera: tp.recuperaGravar } : {}),
        ...(store.temPassos && (comPassos || tinhaPassos) ? { passos: comPassos ? passosValidos : [] } : {}),
        // v16: a coluna vem na mesma migração dos passos.
        ...(store.temPassos ? { cronometro: cron && dur > 0 } : {}),
        // Só manda a etiqueta se o banco já tem etiquetas (migration v6 aplicada).
        ...(store.etiquetas.length || tarefa?.etiqueta_id ? { etiqueta_id: etiqueta } : {}),
        // v18: só manda a nota se o banco já tem as Notas.
        ...(notasAtivas ? { nota_id: notaId } : {}),
      })
      // Corrigiu o tipo: guarda as palavras do título para a próxima vez.
      const aprendidas = v5 ? tp.aprender() : null
      if (aprendidas && store.heroi) await store.salvarConfig({ ...store.heroi.config, tipo_palavras: aprendidas }, true)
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
          <span>📁 Etiqueta</span>
          <div className="pilulas">
            <button type="button" className={`pilula mini ${!etiqueta ? 'on' : ''}`} onClick={() => setEtiqueta(null)}>Nenhuma</button>
            {store.etiquetas.map((e) => (
              <button key={e.id} type="button" className={`pilula mini etq ${etiqueta === e.id ? 'on' : ''}`} onClick={() => setEtiqueta(e.id)}><i style={{ background: e.cor }} />{e.nome}</button>
            ))}
            <button type="button" className="pilula mini" onClick={() => setNovaEtq(true)}>＋ nova</button>
          </div>
        </div>
        {novaEtq && <EtiquetaForm etiqueta={null} aoFechar={() => setNovaEtq(false)} />}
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
        {store.temPassos && dur > 0 && (
          <label className="linha-check">
            <input type="checkbox" checked={cron} onChange={(e) => setCron(e.target.checked)} />
            <span>⏱ Cronômetro regressivo de {textoDuracao(dur)} ao iniciar <small>(só lembrete, não conta pontos)</small></span>
          </label>
        )}
        <SeletorRepete repete={repete} dias={dias} aoMudar={(r, d) => { setRepete(r); setDias(d) }} />
        {repete && <small className="dica">🔁 Ao concluir, você ganha o XP e a próxima já aparece{repete === 'quinzenal' ? ' (a cada 2 semanas, mesmo dia da semana)' : ''}.{!data ? ' Começa hoje.' : ''}</small>}
        {v5 ? (
          <>
            <SeletorTipo tipo={tp.tipo} auto={tp.auto} aoMudar={tp.escolher} />
            <SeletorAlvo alvo={energia} aoMudar={tp.mudarAlvo} recupera={recupera} />
            <SeletorGasto gasto={gasto} alvo={energia} aoMudar={tp.mudarGasto} recupera={recupera} aoRecuperar={tp.mudarRecupera} sugerido={tp.sugerido} />
            {excesso && <p className="dialogo alerta-excesso">{excesso}</p>}
            {(data || repete) && <SeletorPeso peso={peso} tolerancia={tol} temHorario={!!hora} soTolerancia={usaPassos} aoMudar={(p, t) => { setPeso(p); setTol(t) }} />}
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
        {store.temPassos && <CamposPassos ligado={comPassos} passos={passos} aoLigar={setComPassos} aoMudar={setPassos} />}
        <label>Observação (opcional)<textarea rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>
        <CampoNota valor={notaId} aoMudar={setNotaId} />
        <button className="btn btn-principal" disabled={!titulo.trim() || ocupado} onClick={salvar}>▶ SALVAR</button>
        {tarefa && <button className="btn btn-perigo" onClick={async () => { if (confirm(`Apagar "${tarefa.titulo}"? O XP dela também sai.`)) { await apagarTarefa(tarefa.id); aoFechar() } }}>Apagar tarefa</button>}
      </div>
    </Modal>
  )
}

/** v16: "passo a passo da tarefa" no formulário. Cada passo tem um peso; a tarefa vale a soma. */
function CamposPassos({ ligado, passos, aoLigar, aoMudar }: {
  ligado: boolean; passos: PassoRascunho[]; aoLigar: (v: boolean) => void; aoMudar: (p: PassoRascunho[]) => void
}) {
  const muda = (i: number, x: Partial<PassoRascunho>) => aoMudar(passos.map((p, j) => (j === i ? { ...p, ...x } : p)))
  const novo = (): PassoRascunho => ({ titulo: '', peso: 1, intervalo_min: null, cronometro: false })
  const mover = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= passos.length) return
    const n = [...passos]; [n[i], n[j]] = [n[j], n[i]]
    // O 1º passo não tem "anterior": perde o alarme relativo.
    aoMudar(n.map((x, k) => (k === 0 ? { ...x, intervalo_min: null, cronometro: false } : x)))
  }
  const validos = passos.filter((p) => p.titulo.trim())
  const total = ganhoDosPassos(validos).xp
  return (
    <div className="campo passos-form">
      <label className="linha-check">
        <input type="checkbox" checked={ligado} onChange={(e) => { aoLigar(e.target.checked); if (e.target.checked && !passos.length) aoMudar([novo(), novo()]) }} />
        <span>📋 Passo a passo da tarefa</span>
      </label>
      {ligado && (
        <>
          <ol className="passos-editar">
            {passos.map((p, i) => (
              <li key={p.id ?? `novo-${i}`}>
                <span className="passo-num">{i + 1}</span>
                <input maxLength={140} value={p.titulo} placeholder={i === 0 ? 'Ex.: Pôr a roupa na máquina' : 'Próximo passo'}
                  onChange={(e) => muda(i, { titulo: e.target.value })} aria-label={`Passo ${i + 1}`} />
                <select value={p.peso} onChange={(e) => muda(i, { peso: Number(e.target.value) as Peso })} aria-label={`Peso do passo ${i + 1}`}>
                  {([1, 2, 3, 4] as const).map((w) => <option key={w} value={w}>{PESO_NOME[w]} +{XP_POR_PESO[w]}</option>)}
                </select>
                {i > 0 && (
                  <div className="passo-alarme">
                    <select value={p.intervalo_min ?? ''} aria-label={`Alarme do passo ${i + 1}`}
                      onChange={(e) => muda(i, { intervalo_min: e.target.value === '' ? null : Number(e.target.value), ...(e.target.value === '' ? { cronometro: false } : {}) })}>
                      <option value="">⏰ Sem alarme</option>
                      {[...new Set([...INTERVALOS_PASSO, ...(p.intervalo_min != null ? [p.intervalo_min] : [])])].sort((a, b) => a - b)
                        .map((m) => <option key={m} value={m}>⏰ {textoIntervalo(m)} depois do anterior</option>)}
                    </select>
                    {p.intervalo_min != null && (
                      <label className="linha-check mini">
                        <input type="checkbox" checked={p.cronometro} onChange={(e) => muda(i, { cronometro: e.target.checked })} />
                        <span>mostrar contagem regressiva</span>
                      </label>
                    )}
                  </div>
                )}
                <span className="passo-acoes">
                  <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir passo ${i + 1}`}>▲</button>
                  <button type="button" onClick={() => mover(i, 1)} disabled={i === passos.length - 1} aria-label={`Descer passo ${i + 1}`}>▼</button>
                  <button type="button" onClick={() => aoMudar(passos.filter((_, j) => j !== i).map((x, j) => (j === 0 ? { ...x, intervalo_min: null, cronometro: false } : x)))} aria-label={`Tirar passo ${i + 1}`}>✕</button>
                </span>
              </li>
            ))}
          </ol>
          <button type="button" className="btn-inline" onClick={() => aoMudar([...passos, novo()])}>＋ passo</button>
          <small className="dica">
            {validos.length
              ? `Vale +${total} XP (soma dos ${validos.length} passos). Os pontos só entram quando todos estiverem feitos. O alarme toca o tempo escolhido depois que você marcar o passo anterior.`
              : 'Escreva pelo menos um passo.'}
          </small>
        </>
      )}
    </div>
  )
}

/** Na linha da tarefa: cronômetro rodando e contagem até o próximo passo (se pediu contagem). */
function ContagensTarefa({ t }: { t: Tarefa }) {
  const c = useCronometro(t.id)
  const alarme = proximoAlarmePasso(t)
  const contaPasso = !!alarme?.passo.cronometro
  const agora = useAgora(!!c?.fim || contaPasso)
  const partes: string[] = []
  if (c?.fim) partes.push(c.fim > agora ? `⏱ ${textoContagem(c.fim - agora)}` : '⏱ tempo esgotado!')
  else if (c?.restante !== undefined) partes.push(`⏸ ${textoContagem(c.restante)}`)
  if (alarme && contaPasso) partes.push(alarme.quando.getTime() > agora ? `${alarme.passo.titulo} em ${textoContagem(alarme.quando.getTime() - agora)}` : `hora de: ${alarme.passo.titulo}`)
  if (!partes.length) return null
  return <span className="contagem"> · {partes.join(' · ')}</span>
}
