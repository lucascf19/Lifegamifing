import { Custo } from '../components/Custo'
import { useEffect, useMemo, useState } from 'react'
import { aoReceberAcao } from '../lib/ponte'
import { useStore } from '../lib/store'
import { contarDia, itensDoDia, lembretesDoDia, tarefasDoDia } from '../lib/agenda'
import { DIAS_NOMES, dataBonita, deIsoDia, hora, isoDia, somaDias } from '../lib/dates'
import { horarioNoDia, rotinaDoDia } from '../lib/game'
import { OpcoesItem, type ItemAberto } from './OpcoesItem'
import type { Compromisso, Tarefa } from '../lib/types'
import { textoDuracao, textoRepete } from '../lib/repete'
import { TarefaAberta } from './ResumoTarefa'
import { Caixa, Check, Modal, Vazio } from '../components/ui'
import { linkAgenda } from '../lib/publico'
import { OPCOES_PADRAO, ROTULOS_OPCOES, opcoesDoLink, type OpcoesLink } from '../lib/fotoDia'
import { CompromissoForm } from './Formularios'
import { NovoItem } from './NovoItem'
import { MesGrade } from '../components/MesGrade'
import { LembretesDia } from '../components/LembretesDia'
import { contasNoDia } from '../lib/financeiro'
import { ListaContas, MesConta } from './Financeiro'
import type { ContaMes } from '../lib/types'

export function Agenda() {
  const [compartilhar, setCompartilhar] = useState(false)
  const { contaMeses, missoes, compromissos: meus, compromissosParceiro, lembretes, parceria, userId, conclusoes, tarefas, remedios, doses, alternarCompromisso, alternarMissao, alternarTarefa, alternarDose } = useStore()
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
  const [contaAberta, setContaAberta] = useState<ContaMes | null>(null)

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
          const n = contarDia(iso, compromissos, tarefas) + lembretesDoDia(iso, lembretes).length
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

      <LembretesDia dia={dia} />

      {contasNoDia(contaMeses, dia).length > 0 && (
        <Caixa titulo="💰 CONTAS QUE VENCEM">
          <ListaContas meses={contasNoDia(contaMeses, dia)} hoje={hoje} aoAbrir={setContaAberta} />
        </Caixa>
      )}
      {contaAberta && <MesConta mes={contaAberta} aoFechar={() => setContaAberta(null)} />}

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
                    <Custo tarefa={i.tipo === 'tarefa' ? i.tarefa : undefined} missao={i.tipo === 'missao' ? i.missao : undefined} comp={i.tipo === 'compromisso' ? i.comp : undefined} />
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
                  <span className="item-titulo">{t.titulo}<Custo tarefa={t} /></span>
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
                <button className="item-corpo" onClick={() => setRotinaAberta({ tipo: 'missao', missao: m, dia })}><span className="item-titulo">{m.titulo}<Custo missao={m} /></span></button>
                <Check marcado={feitosHoje.has(m.id)} rotulo={`Concluir ${m.titulo}`} aoClicar={() => alternarMissao(m.id, dia)} />
              </li>
            ))}
          </ul>
        </Caixa>
      )}

      {rotinaAberta && <OpcoesItem item={rotinaAberta} aoFechar={() => setRotinaAberta(null)} />}
      {compartilhar && <Compartilhar aoFechar={() => setCompartilhar(false)} />}
      <button className="fab" onClick={() => setNovo(true)} aria-label="Criar tarefa, hábito, evento ou lembrete">+</button>
      {novo && <NovoItem dia={dia} aoFechar={() => setNovo(false)} />}
      {editTarefa && <TarefaAberta key={editTarefa.id} tarefa={editTarefa} aoFechar={() => setEditTarefa(null)} />}
      {editando && (
        <CompromissoForm comp={editando === 'novo' ? null : editando} diaInicial={dia} aoFechar={() => setEditando(null)} />
      )}
    </div>
  )
}


function Compartilhar({ aoFechar }: { aoFechar: () => void }) {
  const { agendaLink, criarLinkAgenda, apagarLinkAgenda, avisar, parceria, convidarParceiro, responderParceria, encerrarParceria } = useStore()
  const [email, setEmail] = useState('')
  const [esconder, setEsconder] = useState(agendaLink?.esconder_titulos ?? false)
  const salvas = agendaLink ? opcoesDoLink(agendaLink.opcoes) : OPCOES_PADRAO
  const [opcoes, setOpcoes] = useState<OpcoesLink>(salvas)
  const mudou = !!agendaLink && (esconder !== agendaLink.esconder_titulos || JSON.stringify(opcoes) !== JSON.stringify(salvas))
  const nada = !ROTULOS_OPCOES.some(([k]) => k !== 'amanha' && opcoes[k])
  const url = agendaLink ? linkAgenda(agendaLink.token) : null

  async function enviar() {
    if (!url) return
    try {
      if (navigator.share) await navigator.share({ title: 'Meu dia', text: 'Meu dia (só leitura):', url })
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
        <p className="sub-claro">Quem tiver o link vê um <b>print do seu dia</b>, igual ao Início: o que tem para hoje e o que já foi feito (riscado), <b>só para ler</b>. Escolha o que entra. Humor e medidas nunca aparecem.</p>
        <div className="opcoes-link">
          {ROTULOS_OPCOES.map(([k, rotulo]) => (
            <label key={k} className="check-linha">
              <input type="checkbox" checked={opcoes[k]} onChange={(e) => setOpcoes({ ...opcoes, [k]: e.target.checked })} />
              {rotulo}
            </label>
          ))}
        </div>
        <label className="check-linha">
          <input type="checkbox" checked={esconder} onChange={(e) => setEsconder(e.target.checked)} />
          Eventos só como “Ocupado” (esconder títulos e locais)
        </label>
        {nada && <p className="sub-claro">⚠ Marque pelo menos uma coisa para o link mostrar.</p>}
        {url ? (
          <>
            <input readOnly value={url} onFocus={(e) => e.target.select()} />
            {mudou && <button className="btn btn-principal" disabled={nada} onClick={() => criarLinkAgenda(esconder, opcoes)}>💾 SALVAR O QUE O LINK MOSTRA</button>}
            <button className={mudou ? 'btn' : 'btn btn-principal'} onClick={enviar}>📤 ENVIAR LINK</button>
            <small className="sub-claro">Quem já tem o link passa a ver o que você salvar aqui. O print se atualiza sozinho sempre que você abre ou mexe no app.</small>
            <button className="btn btn-perigo" onClick={() => confirm('Desativar o link? Quem tem o link antigo não verá mais nada.') && apagarLinkAgenda()}>Desativar link</button>
          </>
        ) : (
          <button className="btn btn-principal" disabled={nada} onClick={() => criarLinkAgenda(esconder, opcoes)}>🔗 CRIAR LINK</button>
        )}
      </div>
    </Modal>
  )
}
