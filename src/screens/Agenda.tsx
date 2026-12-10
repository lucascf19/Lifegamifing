import { useEffect, useMemo, useState } from 'react'
import { aoReceberAcao } from '../lib/ponte'
import { useStore } from '../lib/store'
import { chipsDoDia, contarDia, gradeDoMes, itensDoDia, tarefasDoDia } from '../lib/agenda'
import { DIAS_NOMES, dataBonita, deIsoDia, hora, isoDia, somaDias } from '../lib/dates'
import { horarioNoDia, rotinaDoDia } from '../lib/game'
import { OpcoesItem, type ItemAberto } from './OpcoesItem'
import type { Compromisso, Tarefa } from '../lib/types'
import { textoDuracao, textoRepete } from '../lib/repete'
import { TarefaForm } from './Tarefas'
import { Caixa, Check, Modal, Vazio } from '../components/ui'
import { linkAgenda } from '../lib/publico'
import { CompromissoForm } from './Formularios'
import { NovoItem } from './NovoItem'

export function Agenda() {
  const [compartilhar, setCompartilhar] = useState(false)
  const { missoes, compromissos: meus, compromissosParceiro, parceria, userId, conclusoes, tarefas, remedios, doses, alternarCompromisso, alternarMissao, alternarTarefa, alternarDose } = useStore()
  // Agenda do casal: no Calendário aparecem os meus eventos e os dela/dele (marcados com o nome).
  const compromissos = useMemo(() => [...meus, ...compromissosParceiro], [meus, compromissosParceiro])
  const nomeOutro = parceria?.outro_nome ?? ''
  const [novo, setNovo] = useState(false)
  const [modo, setModoRaw] = useState<'lista' | 'grade'>(() => (localStorage.getItem('cal-modo') === 'grade' ? 'grade' : 'lista'))
  const setModo = (m: 'lista' | 'grade') => { setModoRaw(m); localStorage.setItem('cal-modo', m) }
  const hoje = isoDia()
  const [dia, setDia] = useState(hoje)
  useEffect(() => aoReceberAcao('dia:', (d) => setDia(d)), [])
  useEffect(() => aoReceberAcao('grade:', (d) => { setModo('grade'); setDia(d) }), [])
  const [inicioFaixa, setInicioFaixa] = useState(0)
  const [editando, setEditando] = useState<Compromisso | null | 'novo'>(null)
  const [editTarefa, setEditTarefa] = useState<Tarefa | null>(null)

  const faixa = useMemo(() => Array.from({ length: 7 }, (_, i) => somaDias(new Date(), inicioFaixa + i)), [inicioFaixa])
  const itens = itensDoDia(dia, missoes, compromissos, conclusoes, tarefas, remedios, doses)
  const semHorario = missoes.filter((m) => !horarioNoDia(m, dia) && rotinaDoDia(m, dia))
  const [rotinaAberta, setRotinaAberta] = useState<ItemAberto | null>(null)
  const doDia = tarefasDoDia(dia, tarefas)
  const feitosHoje = new Set(conclusoes.filter((c) => c.dia === dia && c.missao_id).map((c) => c.missao_id))
  const agora = new Date()

  return (
    <div className="tela">
      <header className="topo">
        <h1>CALENDARIO</h1>
        <p className="sub">{dia === hoje ? 'Hoje · ' : ''}{dataBonita(deIsoDia(dia))}</p>
        <div className="modo-cal" role="group" aria-label="Layout do calendário">
          <button className={modo === 'lista' ? 'on' : ''} onClick={() => setModo('lista')} aria-label="Ver em lista">☰</button>
          <button className={modo === 'grade' ? 'on' : ''} onClick={() => setModo('grade')} aria-label="Ver em grade">▦</button>
        </div>
        <button className="btn-topo" onClick={() => setCompartilhar(true)}>{parceria?.status === 'aceita' ? `👥 ${nomeOutro}` : '🔗 Compartilhar'}</button>
      </header>

      {modo === 'grade' ? (
        <MesGrade dia={dia} hoje={hoje} aoEscolher={setDia} compromissos={compromissos} tarefas={tarefas} />
      ) : (
      <div className="faixa-dias">
        <button className="seta" onClick={() => setInicioFaixa((x) => x - 7)} aria-label="Semana anterior">◀</button>
        {faixa.map((d) => {
          const iso = isoDia(d)
          const n = contarDia(iso, compromissos, tarefas)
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
      )}
      {modo === 'grade' && <h2 className="titulo-dia">{dia === hoje ? 'Hoje · ' : ''}{dataBonita(deIsoDia(dia))}</h2>}
      {dia !== hoje && <button className="btn btn-link" onClick={() => { setDia(hoje); setInicioFaixa(0) }}>↺ Voltar para hoje</button>}

      <Caixa titulo="COM HORÁRIO">
        {itens.length === 0 ? (
          <Vazio>Nada marcado. Toque em <b>+</b> para adicionar um compromisso.</Vazio>
        ) : (
          <ul className="linha-tempo">
            {itens.map((i) => {
              const passou = i.fim < agora
              const agoraMesmo = i.inicio <= agora && i.fim > agora
              const dele = i.tipo === 'compromisso' && i.comp.user_id !== userId
              return (
                <li key={i.tipo + i.id} className={`evento ${i.tipo} ${dele ? 'parceiro' : ''} ${i.feito ? 'feito' : ''} ${passou && !i.feito ? 'passou' : ''} ${agoraMesmo ? 'agora' : ''}`}>
                  <span className="evento-hora">{hora(i.inicio)}</span>
                  <button className="evento-corpo" onClick={() => i.tipo === 'compromisso' ? setEditando(i.comp) : i.tipo === 'tarefa' ? setEditTarefa(i.tarefa) : i.tipo === 'missao' ? setRotinaAberta({ tipo: 'missao', missao: i.missao, dia }) : undefined}>
                    <strong>{i.tipo === 'missao' ? '⚔ ' : i.tipo === 'tarefa' ? '📜 ' : i.tipo === 'remedio' ? '💊 ' : ''}{i.titulo}</strong>
                    {dele && <span className="marca-parceiro">👤 {nomeOutro}</span>}
                    <small>
                      {i.tipo === 'compromisso'
                        ? `${i.fim > i.inicio ? `até ${hora(i.fim)} · ${textoDuracao(i.comp.duracao_min)}` : 'sem duração'}${i.comp.repete ? ' · 🔁 ' + textoRepete(i.comp.repete, i.comp.repete_dias) : ''}${i.comp.local ? ' · ' + i.comp.local : ''}`
                        : i.tipo === 'remedio'
                          ? `remédio${i.remedio.dose ? ' · ' + i.remedio.dose : ''}${i.remedio.estoque !== null && i.remedio.estoque < i.remedio.estoque_alerta ? ' · ⚠ estoque baixo' : ''}`
                        : i.tipo === 'tarefa'
                          ? `tarefa${i.fim > i.inicio ? ` · até ${hora(i.fim)}` : ''}${i.tarefa.repete ? ' · 🔁' : ''}`
                          : 'hábito'}
                      {agoraMesmo && ' · AGORA'}
                    </small>
                  </button>
                  {dele ? <span className="check-vazio" aria-hidden /> : <Check
                    marcado={i.feito}
                    rotulo={`Concluir ${i.titulo}`}
                    aoClicar={() => (i.tipo === 'compromisso' ? alternarCompromisso(i.id, dia) : i.tipo === 'tarefa' ? alternarTarefa(i.id) : i.tipo === 'remedio' ? alternarDose(i.remedio.id, dia, i.horario) : alternarMissao(i.id, dia))}
                  />}
                </li>
              )
            })}
          </ul>
        )}
      </Caixa>

      {doDia.length > 0 && (
        <Caixa titulo={`TAREFAS DO DIA (${doDia.filter((t) => !t.concluida_em).length})`}>
          <ul className="lista">
            {doDia.map((t) => (
              <li key={t.id} className={`item ${t.concluida_em ? 'feito' : ''}`}>
                <span className={`prio p${t.prioridade}`}>{'!'.repeat(4 - t.prioridade)}</span>
                <button className="item-corpo" onClick={() => setEditTarefa(t)}>
                  <span className="item-titulo">{t.titulo}</span>
                  <small>{t.data_limite! < hoje && !t.concluida_em ? '⚠ atrasada · ' : ''}tarefa{t.duracao_min ? ` · ⏱${textoDuracao(t.duracao_min)}` : ''}{t.repete ? ' · 🔁' : ''}</small>
                </button>
                <Check marcado={!!t.concluida_em} rotulo={`Concluir ${t.titulo}`} aoClicar={() => alternarTarefa(t.id)} />
              </li>
            ))}
          </ul>
        </Caixa>
      )}

      {semHorario.length > 0 && (
        <Caixa titulo="HÁBITOS SEM HORÁRIO">
          <ul className="lista">
            {semHorario.map((m) => (
              <li key={m.id} className={`item ${feitosHoje.has(m.id) ? 'feito' : ''}`}>
                <span className={`tag ${m.energia}`}>{m.energia === 'hp' ? '♥' : m.energia === 'ambos' ? '♥✦' : '✦'}</span>
                <button className="item-corpo" onClick={() => setRotinaAberta({ tipo: 'missao', missao: m, dia })}><span className="item-titulo">{m.titulo}</span></button>
                <Check marcado={feitosHoje.has(m.id)} rotulo={`Concluir ${m.titulo}`} aoClicar={() => alternarMissao(m.id, dia)} />
              </li>
            ))}
          </ul>
        </Caixa>
      )}

      {rotinaAberta && <OpcoesItem item={rotinaAberta} aoFechar={() => setRotinaAberta(null)} />}
      {compartilhar && <Compartilhar aoFechar={() => setCompartilhar(false)} />}
      <button className="fab" onClick={() => setNovo(true)} aria-label="Criar tarefa, hábito ou evento">+</button>
      {novo && <NovoItem dia={dia} aoFechar={() => setNovo(false)} />}
      {editTarefa && <TarefaForm tarefa={editTarefa} prazoInicial={editTarefa.prazo} aoFechar={() => setEditTarefa(null)} />}
      {editando && (
        <CompromissoForm comp={editando === 'novo' ? null : editando} diaInicial={dia} aoFechar={() => setEditando(null)} />
      )}
    </div>
  )
}


const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const MAX_CHIPS = 3

/** Mês em grade: cada dia mostra barrinhas coloridas dos eventos/tarefas. Tocar num dia mostra tudo dele embaixo. */
function MesGrade({ dia, hoje, aoEscolher, compromissos, tarefas }: {
  dia: string; hoje: string; aoEscolher: (d: string) => void; compromissos: Compromisso[]; tarefas: Tarefa[]
}) {
  const { userId, etiquetas } = useStore()
  const sel = deIsoDia(dia)
  const [ref, setRef] = useState({ ano: sel.getFullYear(), mes: sel.getMonth() })
  useEffect(() => { const d = deIsoDia(dia); setRef({ ano: d.getFullYear(), mes: d.getMonth() }) }, [dia])
  const datas = useMemo(() => gradeDoMes(ref.ano, ref.mes), [ref])
  const semanas = datas[35].slice(0, 7) === `${ref.ano}-${String(ref.mes + 1).padStart(2, '0')}` ? 6 : 5
  const corEtq = (id: string | null | undefined) => etiquetas.find((e) => e.id === id)?.cor
  const mover = (n: number) => setRef(({ ano, mes }) => { const d = new Date(ano, mes + n, 1); return { ano: d.getFullYear(), mes: d.getMonth() } })

  return (
    <div className="mes-grade">
      <div className="mes-topo">
        <button className="seta" onClick={() => mover(-1)} aria-label="Mês anterior">◀</button>
        <strong>{MESES[ref.mes]} {ref.ano}</strong>
        <button className="btn-hoje" onClick={() => aoEscolher(hoje)}>Hoje</button>
        <button className="seta" onClick={() => mover(1)} aria-label="Próximo mês">▶</button>
      </div>
      <div className="mes-semana">{['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((d, i) => <span key={d} className={i === 0 ? 'dom' : i === 6 ? 'sab' : ''}>{d}</span>)}</div>
      <div className="mes-dias">
        {datas.slice(0, semanas * 7).map((iso, i) => {
          const d = deIsoDia(iso)
          const fora = d.getMonth() !== ref.mes
          const chips = chipsDoDia(iso, compromissos, tarefas, userId, corEtq)
          return (
            <button key={iso} className={`mes-dia ${fora ? 'fora' : ''} ${iso === dia ? 'sel' : ''} ${iso === hoje ? 'hoje' : ''} ${i % 7 === 0 ? 'dom' : i % 7 === 6 ? 'sab' : ''}`}
              onClick={() => aoEscolher(iso)} aria-label={`${d.getDate()}: ${chips.length} itens`}>
              <span className="mes-num">{d.getDate()}</span>
              {chips.slice(0, MAX_CHIPS).map((c) => (
                <span key={c.id} className={`chip-dia ${c.feito ? 'feito' : ''}`} style={{ background: c.cor }}>{c.titulo}</span>
              ))}
              {chips.length > MAX_CHIPS && <span className="chip-mais">+{chips.length - MAX_CHIPS}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Compartilhar({ aoFechar }: { aoFechar: () => void }) {
  const { agendaLink, criarLinkAgenda, apagarLinkAgenda, avisar, parceria, convidarParceiro, responderParceria, encerrarParceria } = useStore()
  const [email, setEmail] = useState('')
  const [esconder, setEsconder] = useState(agendaLink?.esconder_titulos ?? false)
  const url = agendaLink ? linkAgenda(agendaLink.token) : null

  async function enviar() {
    if (!url) return
    try {
      if (navigator.share) await navigator.share({ title: 'Minha agenda', text: 'Minha agenda (só leitura):', url })
      else { await navigator.clipboard.writeText(url); avisar('Link copiado!') }
    } catch { /* cancelou */ }
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo="COMPARTILHAR AGENDA">
      <div className="form">
        <h3 className="form-secao">👥 AGENDA DO CASAL</h3>
        {!parceria ? (
          <>
            <p className="sub-claro">Com outra conta do LifeGaming: cada um vê <b>todos</b> os eventos do outro, pode criar os seus e ajustar os do outro (apagar, só quem criou). Tarefas, hábitos, remédios e humor nunca são compartilhados.</p>
            <label>E-mail da conta da outra pessoa<input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@exemplo.com" /></label>
            <button className="btn btn-principal" disabled={!/.+@.+\..+/.test(email.trim())} onClick={async () => { await convidarParceiro(email.trim()); setEmail('') }}>💌 CONVIDAR</button>
          </>
        ) : parceria.status === 'aceita' ? (
          <>
            <p className="sub-claro">Sua agenda está compartilhada com <b>{parceria.outro_nome}</b>. Os eventos de {parceria.outro_nome} aparecem no Calendário com 👤.</p>
            <button className="btn btn-perigo" onClick={() => confirm(`Parar de compartilhar com ${parceria.outro_nome}? Cada um fica com os próprios eventos.`) && encerrarParceria()}>Parar de compartilhar</button>
          </>
        ) : parceria.eu_convidei ? (
          <>
            <p className="sub-claro">Convite enviado para <b>{parceria.outro_nome}</b>. Falta aceitar no app dela/dele (aba Calendário › 🔗 Compartilhar, ou o aviso no Início).</p>
            <button className="btn" onClick={() => encerrarParceria()}>Cancelar convite</button>
          </>
        ) : (
          <>
            <p className="sub-claro"><b>{parceria.outro_nome}</b> quer compartilhar a agenda com você.</p>
            <button className="btn btn-principal" onClick={() => responderParceria(true)}>✔ ACEITAR</button>
            <button className="btn" onClick={() => responderParceria(false)}>Recusar</button>
          </>
        )}

        <h3 className="form-secao">🔗 LINK SÓ PARA VER</h3>
        <p className="sub-claro">Quem tiver o link vê seus compromissos, inclusive os que se repetem (de ontem aos próximos 60 dias), <b>só para ler</b>. Tarefas, remédios, humor e medidas nunca aparecem.</p>
        <label className="check-linha">
          <input type="checkbox" checked={esconder} onChange={(e) => setEsconder(e.target.checked)} />
          Mostrar só “Ocupado” (esconder títulos e locais)
        </label>
        {url ? (
          <>
            <input readOnly value={url} onFocus={(e) => e.target.select()} />
            <button className="btn btn-principal" onClick={enviar}>📤 ENVIAR LINK</button>
            {esconder !== agendaLink!.esconder_titulos && <button className="btn" onClick={() => criarLinkAgenda(esconder)}>Salvar opção</button>}
            <button className="btn btn-perigo" onClick={() => confirm('Desativar o link? Quem tem o link antigo não verá mais nada.') && apagarLinkAgenda()}>Desativar link</button>
          </>
        ) : (
          <button className="btn btn-principal" onClick={() => criarLinkAgenda(esconder)}>🔗 CRIAR LINK</button>
        )}
      </div>
    </Modal>
  )
}
