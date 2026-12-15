import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { useNotas } from '../lib/notas'
import type { Nota, NotaItem, Tarefa } from '../lib/types'
import { CORES_NOTA, filtrarNotas, itensOrdenados, itensParaTexto, nomeDaNota, notaVazia, textoParaItens } from '../lib/notasLogica'
import { Caixa, Check, Modal, Vazio } from '../components/ui'
import { dataBonita, deIsoDia, isoDia, somaDias } from '../lib/dates'
import { TarefaAberta } from './ResumoTarefa'

/** Aba Notas: notas de texto e listas com checkbox, em cartões (estilo Keep). */
export function Notas() {
  const { ativo, carregado, notas, criarNota, abrirNota } = useNotas()
  const [busca, setBusca] = useState('')
  const [arquivadas, setArquivadas] = useState(false)
  const [menu, setMenu] = useState(false)

  if (carregado && !ativo) {
    return (
      <div className="tela">
        <header className="topo"><h1>NOTAS</h1></header>
        <Caixa><p className="dialogo">O banco ainda não tem a atualização das Notas (v18). Assim que ela for aplicada, esta aba funciona.</p></Caixa>
      </div>
    )
  }

  const lista = filtrarNotas(notas, busca, arquivadas)
  const fixadas = lista.filter((n) => n.fixada && !arquivadas)
  const outras = lista.filter((n) => !n.fixada || arquivadas)
  const qtdArquivadas = notas.filter((n) => n.arquivada).length
  const nova = async (tipo: Nota['tipo']) => {
    setMenu(false)
    const id = await criarNota({ tipo })
    if (id) abrirNota(id)
  }

  return (
    <div className="tela">
      <header className="topo">
        <h1>NOTAS</h1>
        <p className="sub">{arquivadas ? 'Arquivadas' : 'Listas, lembretes e ideias'}</p>
      </header>

      <div className="busca">
        <span aria-hidden>🔍</span>
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar nas notas…" aria-label="Procurar nas notas" />
        {busca && <button onClick={() => setBusca('')} aria-label="Limpar busca">✕</button>}
      </div>
      {(qtdArquivadas > 0 || arquivadas) && (
        <button className="btn btn-link" onClick={() => setArquivadas((x) => !x)}>
          {arquivadas ? '← Voltar para as notas' : `🗄 Arquivadas (${qtdArquivadas})`}
        </button>
      )}

      {!lista.length && (
        <Caixa>
          <Vazio>
            {busca ? 'Nada encontrado.' : arquivadas ? 'Nenhuma nota arquivada.' : <>Nenhuma nota ainda. Toque em <b>+</b> para anotar uma ideia ou começar uma lista.</>}
          </Vazio>
        </Caixa>
      )}
      {fixadas.length > 0 && <><p className="notas-grupo">📌 FIXADAS</p><Grade notas={fixadas} /></>}
      {outras.length > 0 && <>{fixadas.length > 0 && <p className="notas-grupo">OUTRAS</p>}<Grade notas={outras} /></>}

      {!arquivadas && <button className="fab" onClick={() => setMenu(true)} aria-label="Nova nota ou lista">+</button>}
      {menu && (
        <Modal aberto aoFechar={() => setMenu(false)} titulo="O QUE VAI ANOTAR?">
          <div className="novo-tipos">
            <button className="novo-tipo" onClick={() => nova('lista')}>
              <span className="novo-icone" aria-hidden>☑</span>
              <span><strong>Lista</strong><small>Itens com checkbox: compras, coisas para levar, o que falta.</small></span>
            </button>
            <button className="novo-tipo" onClick={() => nova('texto')}>
              <span className="novo-icone" aria-hidden>📝</span>
              <span><strong>Nota</strong><small>Texto livre: ideias, lembretes de acesso rápido, medidas.</small></span>
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Grade({ notas }: { notas: Nota[] }) {
  return <div className="notas-grade">{notas.map((n) => <CartaoNota key={n.id} n={n} />)}</div>
}

/** Fundo e faixa da cor da nota (funciona no tema claro e no escuro). */
const estiloCor = (cor: string | null) => (cor ? { '--nota-cor': cor } as React.CSSProperties : undefined)

function CartaoNota({ n }: { n: Nota }) {
  const { abrirNota, alternarItem } = useNotas()
  const { userId, parceria, tarefas } = useStore()
  const minha = n.user_id === userId
  const ligadas = tarefas.filter((t) => t.nota_id === n.id && !t.concluida_em).length
  const itens = itensOrdenados(n.itens)
  const aFazer = itens.filter((i) => !i.feito)
  const feitos = itens.length - aFazer.length
  return (
    // O cartão inteiro abre a nota; só os quadradinhos da lista marcam o item.
    <article className={`nota-cartao ${n.cor ? 'com-cor' : ''}`} style={estiloCor(n.cor)} role="button" tabIndex={0}
      aria-label={`Abrir ${nomeDaNota(n)}`} onClick={() => abrirNota(n.id)}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrirNota(n.id) } }}>
      <div className="nota-cartao-corpo">
        {n.titulo.trim() && <strong className="nota-titulo">{n.titulo}</strong>}
        {n.tipo === 'texto' && n.texto.trim() && <p className="nota-texto">{n.texto.length > 280 ? n.texto.slice(0, 279) + '…' : n.texto}</p>}
        {n.tipo === 'texto' && notaVazia(n) && <p className="nota-texto vazia">Nota vazia</p>}
      </div>
      {n.tipo === 'lista' && (
        <ul className="nota-itens mini">
          {aFazer.slice(0, 8).map((i) => (
            <li key={i.id}>
              <span className="nota-check" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                <Check marcado={false} rotulo={`Marcar ${i.texto}`} aoClicar={() => alternarItem(i.id)} />
              </span>
              <span>{i.texto}</span>
            </li>
          ))}
          {aFazer.length > 8 && <li className="nota-mais">+ {aFazer.length - 8} itens</li>}
          {feitos > 0 && <li className="nota-mais">✔ {feitos} {feitos === 1 ? 'marcado' : 'marcados'}</li>}
          {!itens.length && <li className="nota-mais">Lista vazia</li>}
        </ul>
      )}
      {(n.compartilhada || ligadas > 0 || n.fixada) && (
        <div className="nota-selos">
          {n.fixada && <span title="Fixada">📌</span>}
          {n.compartilhada && <span title="Compartilhada">👥 {minha ? (parceria?.outro_nome ?? 'parceria') : `de ${parceria?.outro_nome ?? 'parceria'}`}</span>}
          {ligadas > 0 && <span title="Tarefas ligadas">✅ {ligadas}</span>}
        </div>
      )}
    </article>
  )
}

/** O que está aberto por cima das abas: a nota (do botão 📝 da tarefa) ou a tarefa (do botão ✅ da nota). */
export function Sobreposicoes() {
  const { notaAberta, abrirNota, tarefaAberta, abrirTarefa } = useNotas()
  const { tarefas } = useStore()
  const t = tarefaAberta ? tarefas.find((x) => x.id === tarefaAberta) : undefined
  return (
    <>
      {notaAberta && <NotaAberta key={notaAberta} id={notaAberta} aoFechar={() => abrirNota(null)} />}
      {t && <TarefaAberta key={t.id} tarefa={t} aoFechar={() => abrirTarefa(null)} />}
    </>
  )
}

/** A nota aberta: dá para editar direto (como no Keep). Salva sozinha. */
function NotaAberta({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const notas = useNotas()
  const { userId, parceria } = useStore()
  const n = notas.nota(id)
  const [titulo, setTitulo] = useState(n?.titulo ?? '')
  const [texto, setTexto] = useState(n?.texto ?? '')
  const [novoItem, setNovoItem] = useState('')
  const [verCores, setVerCores] = useState(false)
  const [painelTarefa, setPainelTarefa] = useState(false)
  const salvos = useRef({ titulo: n?.titulo ?? '', texto: n?.texto ?? '' })

  // Grava título e texto um pouco depois de parar de digitar.
  useEffect(() => {
    if (!n) return
    const t = window.setTimeout(() => {
      if (titulo === salvos.current.titulo && texto === salvos.current.texto) return
      salvos.current = { titulo, texto }
      notas.salvarNota(id, { titulo: titulo.slice(0, 140), texto: texto.slice(0, 20000) })
    }, 700)
    return () => window.clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titulo, texto])

  // Saiu sem fechar (ex.: botão ✅ abriu a tarefa): grava o que faltou.
  const atual = useRef({ titulo, texto })
  atual.current = { titulo, texto }
  useEffect(() => () => {
    const a = atual.current
    if (a.titulo !== salvos.current.titulo || a.texto !== salvos.current.texto) {
      salvos.current = a
      notas.salvarNota(id, { titulo: a.titulo.slice(0, 140), texto: a.texto.slice(0, 20000) })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Esc fecha (no computador), como os outros modais.
  const fecharRef = useRef<() => void>(() => {})
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && fecharRef.current()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])

  if (!n) return null // apagada (aqui ou no outro celular)
  const minha = n.user_id === userId
  const casal = parceria?.status === 'aceita'

  const fechar = async () => {
    const atual = { ...n, titulo, texto }
    if (notaVazia(atual) && minha) { await notas.apagarNota(id, null); aoFechar(); return }
    if (titulo !== salvos.current.titulo || texto !== salvos.current.texto) {
      salvos.current = { titulo, texto }
      await notas.salvarNota(id, { titulo: titulo.slice(0, 140), texto: texto.slice(0, 20000) })
    }
    aoFechar()
  }
  fecharRef.current = fechar
  const trocarTipo = async () => {
    if (n.tipo === 'texto') {
      const itens = textoParaItens(texto)
      setTexto(''); salvos.current.texto = ''
      await notas.salvarNota(id, { tipo: 'lista', texto: '' })
      await notas.trocarItens(id, itens)
    } else {
      const t = itensParaTexto(n.itens)
      setTexto(t); salvos.current.texto = t
      await notas.salvarNota(id, { tipo: 'texto', texto: t })
      await notas.trocarItens(id, [])
    }
  }
  const adicionar = () => {
    // Colar várias linhas vira vários itens.
    for (const i of textoParaItens(novoItem)) notas.adicionarItem(id, i.texto)
    setNovoItem('')
  }
  const itens = itensOrdenados(n.itens)
  const feitos = itens.filter((i) => i.feito).length

  return (
    <div className={`nota-tela ${n.cor ? 'com-cor' : ''}`} style={estiloCor(n.cor)} role="dialog" aria-modal aria-label={nomeDaNota({ ...n, titulo, texto })}>
      <header className="nota-tela-topo">
        <button className="nota-voltar" onClick={fechar} aria-label="Fechar e salvar">←</button>
        <small className="nota-rodape">
          {n.compartilhada ? (minha ? `👥 com ${parceria?.outro_nome ?? 'a parceria'}` : `👥 de ${parceria?.outro_nome ?? 'sua parceria'}`) : '🔒 Só você vê'}
          {' · '}editada {dataBonita(new Date(n.updated_at))}
        </small>
      </header>

      <div className="nota-tela-corpo">
        <input className="nota-campo-titulo" value={titulo} maxLength={140} placeholder="Título"
          onChange={(e) => setTitulo(e.target.value)} aria-label="Título da nota" />
        {n.tipo === 'texto' ? (
          <textarea className="nota-campo-texto" value={texto} placeholder="Escreva aqui…" autoFocus={!n.texto && !n.titulo}
            onChange={(e) => setTexto(e.target.value)} aria-label="Texto da nota" />
        ) : (
          <>
            <ul className="nota-itens">
              {itens.map((i) => <LinhaItem key={i.id} i={i} />)}
            </ul>
            <div className="nota-novo-item">
              <span aria-hidden>＋</span>
              <input value={novoItem} placeholder="Item da lista" autoFocus={!n.itens.length} maxLength={2000}
                onChange={(e) => setNovoItem(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar() } }}
                onBlur={() => novoItem.trim() && adicionar()} aria-label="Novo item" />
            </div>
            {feitos > 0 && <button className="btn-inline nota-limpar" onClick={() => notas.limparMarcados(id)}>🧹 Limpar {feitos} {feitos === 1 ? 'marcado' : 'marcados'}</button>}
          </>
        )}
        <TarefasDaNota n={n} />
      </div>

      {painelTarefa && <PainelTarefa n={n} titulo={titulo} aoFechar={() => setPainelTarefa(false)} />}
      {verCores && (
        <div className="nota-cores" role="group" aria-label="Cor da nota">
          {CORES_NOTA.map((c) => (
            <button key={c.nome} className={`nota-cor ${n.cor === c.cor ? 'on' : ''}`} style={{ background: c.cor ?? 'transparent' }}
              aria-label={c.nome} title={c.nome} onClick={() => { notas.salvarNota(id, { cor: c.cor }); setVerCores(false) }}>{c.cor ? '' : '∅'}</button>
          ))}
        </div>
      )}
      <div className="nota-barra" role="toolbar" aria-label="Opções da nota">
        <button className={painelTarefa ? 'on' : ''} onClick={() => { setVerCores(false); setPainelTarefa((x) => !x) }} aria-expanded={painelTarefa} title="Virar tarefa ou ligar numa tarefa">✅</button>
        <button className={verCores ? 'on' : ''} onClick={() => { setPainelTarefa(false); setVerCores((x) => !x) }} aria-expanded={verCores} title="Cor">🎨</button>
        <button className={n.fixada ? 'on' : ''} onClick={() => notas.salvarNota(id, { fixada: !n.fixada })} aria-pressed={n.fixada} title={n.fixada ? 'Desafixar' : 'Fixar no topo'}>📌</button>
        <button onClick={trocarTipo} title={n.tipo === 'texto' ? 'Virar lista com checkbox' : 'Virar texto'}>{n.tipo === 'texto' ? '☑' : '¶'}</button>
        {minha && casal && (
          <button className={n.compartilhada ? 'on' : ''} aria-pressed={n.compartilhada}
            title={n.compartilhada ? `Parar de compartilhar com ${parceria!.outro_nome}` : `Compartilhar com ${parceria!.outro_nome}`}
            onClick={() => notas.salvarNota(id, { compartilhada: !n.compartilhada })}>👥</button>
        )}
        <button onClick={async () => { await notas.salvarNota(id, { arquivada: !n.arquivada }); aoFechar() }} title={n.arquivada ? 'Desarquivar' : 'Arquivar'}>{n.arquivada ? '📤' : '🗄'}</button>
        {minha && (
          <button title="Apagar" onClick={async () => { if (confirm(`Apagar "${nomeDaNota({ ...n, titulo, texto })}"?`)) await notas.apagarNota(id) }}>🗑</button>
        )}
      </div>
    </div>
  )
}

function LinhaItem({ i }: { i: NotaItem }) {
  const { alternarItem, editarItem, apagarItem } = useNotas()
  const [t, setT] = useState(i.texto)
  useEffect(() => setT(i.texto), [i.texto])
  return (
    <li className={i.feito ? 'feito' : ''}>
      <Check marcado={i.feito} rotulo={`${i.feito ? 'Desmarcar' : 'Marcar'} ${i.texto}`} aoClicar={() => alternarItem(i.id)} />
      <input value={t} maxLength={500} onChange={(e) => setT(e.target.value)} onBlur={() => editarItem(i.id, t)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} aria-label="Item" />
      <button className="btn-x mini" onClick={() => apagarItem(i.id)} aria-label={`Tirar ${i.texto}`}>✕</button>
    </li>
  )
}

const hojeEAmanha = () => ({ hoje: isoDia(), amanha: isoDia(somaDias(new Date(), 1)) })
function quandoTarefa(dia: string | null) {
  const { hoje, amanha } = hojeEAmanha()
  return !dia ? 'sem data' : dia === hoje ? 'hoje' : dia === amanha ? 'amanhã' : dataBonita(deIsoDia(dia))
}

/** Tarefas ligadas à nota, em pílulas pequenas: tocar abre o resumo da tarefa. */
function TarefasDaNota({ n }: { n: Nota }) {
  const { tarefas } = useStore()
  const { abrirTarefa } = useNotas()
  const abertas = tarefas.filter((t) => t.nota_id === n.id && !t.concluida_em)
    .sort((a, b) => (a.data_limite ?? '9').localeCompare(b.data_limite ?? '9'))
  if (!abertas.length) return null
  return (
    <div className="nota-tarefas">
      {abertas.slice(0, 4).map((t) => (
        <button key={t.id} className="nota-tarefa-chip" onClick={() => abrirTarefa(t.id)} title="Abrir a tarefa">
          ✅ <span>{t.titulo}</span> <small>· {quandoTarefa(t.data_limite)} ›</small>
        </button>
      ))}
    </div>
  )
}

/** Painel do ✅ da barra: cria a tarefa (escolhendo o dia) ou liga numa que já existe. */
function PainelTarefa({ n, titulo, aoFechar }: { n: Nota; titulo: string; aoFechar: () => void }) {
  const { tarefas, salvarTarefa } = useStore()
  const { ligarTarefa } = useNotas()
  const [nome, setNome] = useState(titulo.trim() || nomeDaNota(n))
  const { hoje, amanha } = hojeEAmanha()
  const [dia, setDia] = useState<string>(hoje)
  const livres = tarefas.filter((t) => !t.concluida_em && !t.nota_id)
  const criar = async () => {
    if (!nome.trim()) return
    await salvarTarefa({ titulo: nome.trim().slice(0, 140), prazo: 'curto', data_limite: dia || null, nota_id: n.id })
    aoFechar()
  }
  return (
    <div className="nota-painel">
      <input className="nota-painel-nome" value={nome} maxLength={140} onChange={(e) => setNome(e.target.value)} aria-label="Nome da tarefa" />
      <div className="pilulas">
        <button type="button" className={`pilula mini ${dia === hoje ? 'on' : ''}`} onClick={() => setDia(hoje)}>Hoje</button>
        <button type="button" className={`pilula mini ${dia === amanha ? 'on' : ''}`} onClick={() => setDia(amanha)}>Amanhã</button>
        <button type="button" className={`pilula mini ${!dia ? 'on' : ''}`} onClick={() => setDia('')}>Sem data</button>
        <input type="date" className="pilula-data" value={dia} onChange={(e) => setDia(e.target.value)} aria-label="Outro dia" />
      </div>
      <div className="nota-painel-acoes">
        <button className="pilula mini on" disabled={!nome.trim()} onClick={criar}>✅ Criar tarefa para {quandoTarefa(dia || null)}</button>
        {livres.length > 0 && (
          <select value="" onChange={(e) => e.target.value && ligarTarefa(e.target.value, n.id).then(aoFechar)} aria-label="Ligar numa tarefa que já existe">
            <option value="">ou ligar numa tarefa…</option>
            {livres.map((t) => <option key={t.id} value={t.id}>{t.titulo}</option>)}
          </select>
        )}
      </div>
    </div>
  )
}

/** Botão 📝 da tarefa (resumo rápido): abre a nota ligada, ou liga/cria uma. */
export function BotaoNotaDaTarefa({ t, antesDeAbrir }: { t: Tarefa; antesDeAbrir?: () => void }) {
  const { ativo, nota, notas, abrirNota, criarNota, ligarTarefa } = useNotas()
  const [escolher, setEscolher] = useState(false)
  if (!ativo) return null
  const n = nota(t.nota_id)
  const abrir = (id: string) => { antesDeAbrir?.(); abrirNota(id) }
  if (n) {
    return (
      <div className="tarefa-nota">
        <button className="btn" onClick={() => abrir(n.id)}>📝 NOTA: {nomeDaNota(n)}</button>
        <button className="btn-inline" onClick={() => ligarTarefa(t.id, null)}>soltar</button>
      </div>
    )
  }
  const disponiveis = notas.filter((x) => !x.arquivada)
  return (
    <div className="tarefa-nota">
      <button className="btn" onClick={() => setEscolher((x) => !x)} aria-expanded={escolher}>📝 LIGAR UMA NOTA</button>
      {escolher && (
        <div className="nota-tarefa-painel">
          <button className="btn" onClick={async () => {
            const id = await criarNota({ tipo: 'texto', titulo: t.titulo })
            if (id) { await ligarTarefa(t.id, id); abrir(id) }
          }}>＋ Nova nota para esta tarefa</button>
          {disponiveis.length > 0 && (
            <label>Ou escolher uma nota
              <select value="" onChange={(e) => e.target.value && ligarTarefa(t.id, e.target.value).then(() => setEscolher(false))}>
                <option value="">Escolher nota…</option>
                {disponiveis.map((x) => <option key={x.id} value={x.id}>{nomeDaNota(x)}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  )
}

/** Botão pequeno 📝 na linha da tarefa (lista), quando ela tem nota ligada. */
export function AtalhoNota({ t }: { t: Tarefa }) {
  const { nota, abrirNota } = useNotas()
  const n = nota(t.nota_id)
  if (!n) return null
  return <button className="btn-nota-linha" onClick={() => abrirNota(n.id)} aria-label={`Abrir nota ${nomeDaNota(n)}`} title={nomeDaNota(n)}>📝</button>
}

/** Campo "📝 Nota" no formulário da tarefa. */
export function CampoNota({ valor, aoMudar }: { valor: string | null; aoMudar: (id: string | null) => void }) {
  const { ativo, notas, nota } = useNotas()
  if (!ativo) return null
  const opcoes = notas.filter((x) => !x.arquivada || x.id === valor)
  return (
    <label>📝 Nota ligada (opcional)
      <select value={valor ?? ''} onChange={(e) => aoMudar(e.target.value || null)}>
        <option value="">Nenhuma</option>
        {valor && !nota(valor) && <option value={valor}>(nota indisponível)</option>}
        {opcoes.map((x) => <option key={x.id} value={x.id}>{nomeDaNota(x)}</option>)}
      </select>
    </label>
  )
}
