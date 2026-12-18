import { Custo } from '../components/Custo'
import { LembretesDia } from '../components/LembretesDia'
import { PerdidosEscudo } from '../components/PerdidosEscudo'
import { PainelRecompensas } from '../components/Recompensas'
import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { agoraEProximo, itensDoDia, tarefasDoDia, type ItemAgenda } from '../lib/agenda'
import { buffAtivo, energiaHoje, horarioNoDia, humor, nivelDe, rotinaDoDia, sentimento, sequencia, ENERGIA_MAX } from '../lib/game'
import { px, hora, inicioSemana, isoDia, minutosAte, textoTempo, dataBonita } from '../lib/dates'
import { Barra, Caixa, Check, Vazio } from '../components/ui'
import { Personagem } from '../components/Personagem'
import { ResumoNoite } from '../components/Aprendizado'
import { AvisoTesteClasse } from '../components/TesteClasse'
import type { Aba } from '../components/Nav'
import { PainelRotinas } from './Rotinas'
import { useCristais } from './Heroi'
import { OpcoesItem, type ItemAberto } from './OpcoesItem'
import { LinhaDeslizar } from '../components/Deslizar'
import { MudarData } from '../components/MudarData'
import { compararTarefas } from '../lib/ordemTarefas'
import { tarefasUrgentes } from '../lib/urgentes'
import type { Tarefa } from '../lib/types'
import { motorHoje, motorLigado, previsaoHoje, textoExcesso } from '../lib/motorApp'
import { contasDoDia } from '../lib/financeiro'
import { CheckinSono, faltaCheckin } from '../components/CheckinSono'
import { emocao as emocaoDe, DIVIDA_POR_NOITE, EMOCOES, QUALIDADES } from '../lib/sono'
import type { Lancamento } from '../lib/motor'
import { ListaContas, MesConta } from './Financeiro'
import type { ContaMes } from '../lib/types'

export function Inicio({ irPara }: { irPara: (a: Aba) => void }) {
  const store = useStore()
  const { heroi, missoes, compromissos, conclusoes, tarefas, humores, escudos, pontos, xpTotal, remedios, doses,
    alternarMissao, alternarCompromisso, alternarTarefa, alternarDose, alternarEscudo, pedirHumor, pedidoHumor } = store
  const hoje = isoDia()
  const cristais = useCristais()
  const [aberto, setAberto] = useState<ItemAberto | null>(null)
  const [mudarData, setMudarData] = useState<Tarefa | null>(null)
  const [contaAberta, setContaAberta] = useState<ContaMes | null>(null)
  const [checkin, setCheckin] = useState(false)
  const v6 = motorLigado(heroi?.config)

  // v6: o check-in do sono é a primeira coisa do dia (e substitui a pergunta de humor do dia).
  useEffect(() => {
    if (v6 && faltaCheckin(store.registros)) setCheckin(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoje, v6, store.registros.length])

  // Pergunta de humor do dia: uma vez por dia, ao abrir o app (pode pular). No v6, quem faz isso é o check-in do sono.
  useEffect(() => {
    if (v6) return
    const jaRespondeu = humores.some((h) => h.dia === hoje && h.origem === 'diario')
    if (!jaRespondeu && localStorage.getItem('humor-diario') !== hoje && !pedidoHumor) pedirHumor('diario')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoje, v6])

  // Marco interno do XP no começo do v6 (não aparece): para comparar quando os níveis existirem.
  const xpMostrado = heroi && v6 ? xpTotal : null
  useEffect(() => {
    if (!heroi || !v6 || heroi.config?.xp_marco || xpMostrado == null) return
    store.salvarConfig({ ...heroi.config, xp_marco: { dia: hoje, xp: xpMostrado } }, true).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v6, !!heroi?.config?.xp_marco])

  if (!heroi) return null
  const agora = new Date()
  // Modo RPG (Herói › Modo RPG): HP/MP/XP vêm do motor v6 (sono, gasto, importância, tolerância, escudo).
  const semana = isoDia(inicioSemana())
  const mt = motorLigado(heroi.config)
    ? motorHoje({ ...store, config: heroi.config, metaAguaMl: heroi.meta_agua_ml }, agora, 2, semana)
    : null
  const { hp, mp } = mt ? mt.estado : energiaHoje(pontos, hoje)
  // v6 etapa 3: alerta de excesso (o que falta hoje gasta mais do que a barra tem).
  const excesso = mt ? textoExcesso(previsaoHoje({ ...store, config: heroi.config }, mt.pendentesHoje, agora), mt.estado) : null
  const lv = nivelDe(xpTotal + (mt?.xpAjuste ?? 0))
  const pendente = new Map((mt?.pendentesHoje ?? []).map((a) => [a.ocorrencia.id, a]))
  const avalDe = (i: ItemAgenda) => pendente.get(i.tipo === 'missao' ? `missao:${i.id}:${hoje}` : `tarefa:${i.id}`)
  const usarEscudo = () => {
    alternarEscudo()
  }
  const h = humor(hp, mp)
  const emo = mt ? emocaoDe(hp, mp, mt.inicio.divida, agora.getHours()) : null
  const frase = emo ? EMOCOES[emo].frase : h.frase
  const streak = sequencia(pontos, agora, escudos)
  const buff = buffAtivo(tarefas)
  const recuperacao = escudos.includes(hoje)
  const humorHoje = humores.find((x) => x.dia === hoje)

  // Urgentes (Alta ou Crítico, atrasadas ou de hoje): bloco no topo; saem das listas de baixo.
  const urgentes = tarefasUrgentes(tarefas, hoje)
  const ehUrg = new Set(urgentes.map((t) => t.id))

  const itens = itensDoDia(hoje, missoes, compromissos, conclusoes, tarefas)
  const { atual, proximo } = agoraEProximo(itens, agora)
  const principal = atual ?? proximo

  // "Hoje pela frente": tudo do dia que ainda não foi feito (com remédios), menos o que já está em AGORA.
  const doDia = itensDoDia(hoje, missoes, compromissos, conclusoes, tarefas, remedios, doses)
  const pendentes = doDia.filter((i) => !i.feito && !(principal && i.tipo === principal.tipo && i.id === principal.id)
    && !(i.tipo === 'tarefa' && ehUrg.has(i.id)))
  const feitosDia = doDia.filter((i) => i.feito).length
  const tarefasHoje = tarefasDoDia(hoje, tarefas).filter((t) => !t.concluida_em && !ehUrg.has(t.id))
  // v12: contas atrasadas e as que vencem hoje ficam no TOPO de "Hoje pela frente".
  const contasHoje = contasDoDia(store.contaMeses, hoje)
  const rotinasSemHora = missoes.filter((m) => !horarioNoDia(m, hoje) && rotinaDoDia(m, hoje) && !conclusoes.some((c) => c.missao_id === m.id && c.dia === hoje))
  const abrir = (i: ItemAgenda) =>
    i.tipo === 'missao' ? setAberto({ tipo: 'missao', missao: i.missao, dia: hoje })
      : i.tipo === 'tarefa' ? setAberto({ tipo: 'tarefa', tarefa: i.tarefa })
        : i.tipo === 'compromisso' ? setAberto({ tipo: 'compromisso', comp: i.comp, dia: hoje })
          : undefined
  const marcar = (i: ItemAgenda) =>
    i.tipo === 'compromisso' ? alternarCompromisso(i.id, hoje) : i.tipo === 'tarefa' ? alternarTarefa(i.id)
      : i.tipo === 'remedio' ? alternarDose(i.remedio.id, hoje, i.horario) : alternarMissao(i.id, hoje)
  const habitos = missoes.filter((m) => rotinaDoDia(m, hoje))
  const feitos = new Set(conclusoes.filter((c) => c.dia === hoje && c.missao_id).map((c) => c.missao_id))
  const curtas = tarefas.filter((t) => !t.concluida_em && t.prazo === 'curto' && !ehUrg.has(t.id))
    .sort(compararTarefas) // mesma ordem da tela Tarefas (dia, ordem manual, hora, prioridade)


  return (
    <div className="tela">
      <header className="topo">
        <h1>{px(dataBonita(agora).toUpperCase())}</h1>
        <p className="sub">{saudacao(agora)}, {heroi.nome}!</p>
      </header>

      <Caixa className="status">
        <div className="status-linha">
          <div className="status-info">
            <div className="status-nome">
              <strong>{px(heroi.nome.toUpperCase())}</strong>
              <span className="lv">Lv{lv.nivel}</span>
            </div>
            <Barra rotulo="HP" valor={hp} max={ENERGIA_MAX} tipo="hp" />
            <Barra rotulo="MP" valor={mp} max={ENERGIA_MAX} tipo="mp" />
            <Barra rotulo="XP" valor={lv.xpNoNivel} max={lv.xpNecessario} tipo="xp" />
          </div>
          <div className="status-sprite">
            <Personagem config={heroi.config} classe={heroi.classe} tamanho={84} pulando={!recuperacao} emocao={emo ?? undefined} energia={mt ? { hp, mp } : undefined} />
            {!emo && <span className="humor">{humorHoje ? sentimento(humorHoje.sentimento).emoji : h.emoji}</span>}
          </div>
        </div>
        <div className="chips">
          <span className="chip">🔥 {streak} {streak === 1 ? 'dia seguido' : 'dias seguidos'}</span>
          <span className="chip">💎 {cristais}</span>
          {buff && <span className="chip chip-buff">★ +25% XP até {hora(buff)}</span>}
          {recuperacao && <span className="chip chip-escudo">🛡 {mt ? 'Escudo ativo' : 'Recuperação'}</span>}
          {mt && !recuperacao && <span className="chip">🛡 {mt.escudo.saldo}</span>}
          {mt?.estado.exausto && <span className="chip chip-exausto">😵 Exausto</span>}
        </div>
      </Caixa>

      <AvisoTesteClasse />
      {mt && !recuperacao && <ResumoNoite />}
      {store.parceria?.status === 'pendente' && !store.parceria.eu_convidei && (
        <Caixa escura>
          <p className="dialogo">💌 {store.parceria.outro_nome.toUpperCase()} quer compartilhar a agenda com você. Vocês vão ver os eventos um do outro (tarefas e hábitos continuam só seus).</p>
          <div className="linha">
            <button className="btn btn-principal" onClick={() => store.responderParceria(true)}>✔ Aceitar</button>
            <button className="btn" onClick={() => store.responderParceria(false)}>Recusar</button>
          </div>
        </Caixa>
      )}
      {mt ? (
        <Caixa escura>
          {recuperacao ? (
            <p className="dialogo">🛡 ESCUDO ATIVO. Hoje é um dia que não conta: nada tira XP (nem o crítico), o que você fizer ainda dá XP e nenhuma notificação toca. A energia continua real: descanse.</p>
          ) : mt.alertas.length ? (
            mt.alertas.map((a) => <p key={a.texto} className={`dialogo alerta-${a.tipo}`}>{a.texto}</p>)
          ) : (
            <p className="dialogo">{heroi.nome.toUpperCase()} {frase}</p>
          )}
          {!recuperacao && excesso && (
            <>
              <p className="dialogo alerta-excesso">{excesso}</p>
              <button className="btn btn-link" onClick={() => irPara('tarefas')}>Ver tarefas ▶</button>
            </>
          )}
          {!mt.inicio.checkin && <button className="btn btn-link" onClick={() => setCheckin(true)}>🌙 Fazer o check-in do sono</button>}
          {recuperacao ? <button className="btn btn-link" onClick={usarEscudo}>Desligar escudo (a carga volta)</button>
            : mt.escudo.saldo > 0 && (mt.estado.exausto || hp + mp < 110 || mt.alertas.some((a) => a.tipo === 'escudo'))
              && <button className="btn btn-link" onClick={usarEscudo}>Dia difícil? Usar 🛡 escudo ({mt.escudo.saldo})</button>}
        </Caixa>
      ) : recuperacao ? (
        <Caixa escura>
          <p className="dialogo">🛡 MODO RECUPERAÇÃO. Hoje não tem cobrança: faça só o que der. Sua sequência está protegida.</p>
          <button className="btn btn-link" onClick={alternarEscudo}>Desligar</button>
        </Caixa>
      ) : (
        <Caixa escura>
          <p className="dialogo">{heroi.nome.toUpperCase()} {h.frase}</p>
          {hp + mp < 110 && <button className="btn btn-link" onClick={alternarEscudo}>Dia difícil? Ativar 🛡 Modo Recuperação</button>}
        </Caixa>
      )}

      {mt && <Extrato lancamentos={mt.estado.lancamentos} inicio={mt.inicio} qualidade={store.registros.find((r) => r.dia === hoje && r.tipo === 'sono')?.qualidade ?? null} />}
      {checkin && mt && <CheckinSono divida={mt.inicio.divida} aoFechar={() => setCheckin(false)} />}

      <PerdidosEscudo />
      <LembretesDia dia={isoDia()} />

      <Caixa titulo="ROTINAS DE HOJE">
        <PainelRotinas />
      </Caixa>

      <Caixa titulo={atual?.tipo === 'compromisso' ? '🛡 EM COMPROMISSO' : 'AGORA'}>
        {atual ? (
          <ItemAgora titulo={atual.titulo} sub={`até ${hora(atual.fim)}${atual.tipo === 'compromisso' ? ' · Escudo de Compromisso: o resto pode esperar' : ''}`} destaque feito={atual.feito}
            aoAbrir={() => abrir(atual)} aoMarcar={() => marcar(atual)} />
        ) : proximo ? (
          <ItemAgora titulo={proximo.titulo} sub={`${hora(proximo.inicio)} · ${textoTempo(minutosAte(proximo.inicio, agora))}`} feito={false}
            aoAbrir={() => abrir(proximo)} aoMarcar={() => marcar(proximo)} />
        ) : (
          <Vazio>Nada com horário pelo resto do dia. Respira. 🌿</Vazio>
        )}
        {atual && proximo && <p className="depois">Depois: <b>{proximo.titulo}</b> às {hora(proximo.inicio)}</p>}
        <button className="btn btn-link" onClick={() => irPara('calendario')}>Ver calendário ▶</button>
      </Caixa>

      {urgentes.length > 0 && (
        <Caixa titulo={`🚨 URGENTE · ${urgentes.length}`} className="urgentes">
          <ul className="lista">
            {urgentes.map((t) => {
              const atrasada = t.data_limite! < hoje
              return (
                <Linha key={'u' + t.id} tarefa={t} aoDeslizar={setMudarData} className={atrasada ? 'passou' : ''}>
                  <span className={`prio p${t.prioridade}`}>{'!'.repeat(4 - t.prioridade)}</span>
                  <button className="item-corpo" onClick={() => setAberto({ tipo: 'tarefa', tarefa: t })}>
                    <span className="item-titulo">{t.titulo}<Custo tarefa={t} /></span>
                    <small>
                      {atrasada ? `⚠ atrasada desde ${t.data_limite!.slice(8, 10)}/${t.data_limite!.slice(5, 7)}` : `hoje${t.hora ? ` · ${t.hora.slice(0, 5)}` : ''}`}
                      {t.peso === 4 ? ' · crítico' : ''}
                    </small>
                  </button>
                  <Check marcado={false} rotulo={`Concluir ${t.titulo}`} aoClicar={() => alternarTarefa(t.id)} />
                </Linha>
              )
            })}
          </ul>
        </Caixa>
      )}

      <Caixa titulo={`HOJE PELA FRENTE · ${contasHoje.length + pendentes.length + tarefasHoje.length + rotinasSemHora.length}`} className="pela-frente">
        {contasHoje.length > 0 && (
          <div className="contas-topo">
            <ListaContas meses={contasHoje} hoje={hoje} aoAbrir={setContaAberta} />
            <button className="btn btn-link" onClick={() => irPara('financeiro')}>Ver financeiro ▶</button>
          </div>
        )}
        {contasHoje.length + pendentes.length + tarefasHoje.length + rotinasSemHora.length === 0 ? (
          <Vazio>Mais nada para hoje. 🎉</Vazio>
        ) : pendentes.length + tarefasHoje.length + rotinasSemHora.length === 0 ? null : (
          <ul className="lista">
            {pendentes.map((i) => {
              const passou = i.fim < agora && i.inicio < agora
              const av = mt ? avalDe(i) : undefined
              const aviso = !passou ? '' : !mt ? ' · ⚠ passou'
                : av?.faltamMin != null ? ` · ⏳ tolerância: ${textoTempoCurto(av.faltamMin)}`
                : i.tipo === 'missao' || i.tipo === 'tarefa' ? ' · ✖ estourou' : ' · ⚠ passou'
              return (
                <Linha key={i.tipo + i.id} className={passou ? 'passou' : ''} tarefa={i.tipo === 'tarefa' ? i.tarefa : null} aoDeslizar={setMudarData}>
                  <span className="hora-item">{hora(i.inicio)}</span>
                  <button className="item-corpo" onClick={() => abrir(i)} disabled={i.tipo === 'remedio'}>
                    <span className="item-titulo">{i.tipo === 'missao' ? '⚔ ' : i.tipo === 'tarefa' ? '📜 ' : i.tipo === 'remedio' ? '💊 ' : '📅 '}{i.titulo}<Custo tarefa={i.tipo === 'tarefa' ? i.tarefa : undefined} missao={i.tipo === 'missao' ? i.missao : undefined} comp={i.tipo === 'compromisso' ? i.comp : undefined} /></span>
                    <small>{i.tipo === 'missao' ? 'rotina' : i.tipo === 'tarefa' ? 'tarefa' : i.tipo === 'remedio' ? (i.remedio.dose ?? 'remédio') : 'compromisso'}{aviso}</small>
                  </button>
                  <Check marcado={false} rotulo={`Concluir ${i.titulo}`} aoClicar={() => marcar(i)} />
                </Linha>
              )
            })}
            {tarefasHoje.map((t) => (
              <Linha key={'t' + t.id} tarefa={t} aoDeslizar={setMudarData}>
                <span className="hora-item">hoje</span>
                <button className="item-corpo" onClick={() => setAberto({ tipo: 'tarefa', tarefa: t })}>
                  <span className="item-titulo">📜 {t.titulo}<Custo tarefa={t} /></span>
                  <small>tarefa · sem hora</small>
                </button>
                <Check marcado={false} rotulo={`Concluir ${t.titulo}`} aoClicar={() => alternarTarefa(t.id)} />
              </Linha>
            ))}
            {rotinasSemHora.map((m) => (
              <li key={'m' + m.id} className="item">
                <span className="hora-item">hoje</span>
                <button className="item-corpo" onClick={() => setAberto({ tipo: 'missao', missao: m, dia: hoje })}>
                  <span className="item-titulo">⚔ {m.titulo}<Custo missao={m} /></span>
                  <small>rotina · sem hora</small>
                </button>
                <Check marcado={false} rotulo={`Concluir ${m.titulo}`} aoClicar={() => alternarMissao(m.id, hoje)} />
              </li>
            ))}
          </ul>
        )}
        {feitosDia > 0 && <p className="pela-frente-feitos">✔ {feitosDia} já {feitosDia === 1 ? 'feito' : 'feitos'} hoje</p>}
        <small className="sub-claro">Toque num item para pular, mudar de dia ou editar. Deslize uma tarefa para o lado para trocar a data.</small>
      </Caixa>

      {!recuperacao && (
        <Caixa titulo={`TAREFAS DE CURTO PRAZO · ${curtas.length}`}>
          {curtas.length === 0 ? (
            <Vazio>Nada pendente. <button className="btn-inline" onClick={() => irPara('tarefas')}>Anotar tarefa</button></Vazio>
          ) : (
            <ul className="lista">
              {curtas.slice(0, 4).map((t) => (
                <Linha key={t.id} tarefa={t} aoDeslizar={setMudarData}>
                  <span className={`prio p${t.prioridade}`}>{'!'.repeat(4 - t.prioridade)}</span>
                  <button className="item-corpo" onClick={() => setAberto({ tipo: 'tarefa', tarefa: t })}>
                    <span className="item-titulo">{t.titulo}<Custo tarefa={t} />{t.data_limite && <small> · até {t.data_limite.slice(8, 10)}/{t.data_limite.slice(5, 7)}</small>}</span>
                  </button>
                  <Check marcado={false} rotulo={`Concluir ${t.titulo}`} aoClicar={() => alternarTarefa(t.id)} />
                </Linha>
              ))}
              {curtas.length > 4 && <li className="mais" onClick={() => irPara('tarefas')}>+{curtas.length - 4} tarefas…</li>}
            </ul>
          )}
        </Caixa>
      )}

      {habitos.length > 0 && (
        <Caixa titulo={`HÁBITOS EXTRAS · ${habitos.filter((m) => feitos.has(m.id)).length}/${habitos.length}`}>
          <ul className="lista">
            {habitos.map((m) => (
              <li key={m.id} className={`item ${feitos.has(m.id) ? 'feito' : ''}`}>
                <span className={`tag ${m.energia}`}>{m.energia === 'hp' ? '♥' : m.energia === 'ambos' ? '♥✦' : '✦'}</span>
                <button className="item-corpo" onClick={() => setAberto({ tipo: 'missao', missao: m, dia: hoje })}>
                  <span className="item-titulo">{m.titulo}<Custo missao={m} />{horarioNoDia(m, hoje) && <small> · {horarioNoDia(m, hoje)!.slice(0, 5)}</small>}</span>
                </button>
                <Check marcado={feitos.has(m.id)} rotulo={`Concluir ${m.titulo}`} aoClicar={() => alternarMissao(m.id, hoje)} />
              </li>
            ))}
          </ul>
        </Caixa>
      )}

      <PainelRecompensas resumo />

      {aberto && <OpcoesItem item={aberto} aoFechar={() => setAberto(null)} />}
      {mudarData && <MudarData tarefa={mudarData} aoFechar={() => setMudarData(null)} />}
      {contaAberta && <MesConta mes={contaAberta} aoFechar={() => setContaAberta(null)} />}
    </div>
  )
}

function ItemAgora({ titulo, sub, destaque = false, feito, aoMarcar, aoAbrir }: { titulo: string; sub: string; destaque?: boolean; feito: boolean; aoMarcar: () => void; aoAbrir?: () => void }) {
  return (
    <div className={`agora ${destaque ? 'destaque' : ''}`}>
      <span className="cursor">▶</span>
      <button className="agora-texto item-tocavel" onClick={aoAbrir} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }}>
        <strong>{titulo}</strong>
        <small>{sub}</small>
      </button>
      <Check marcado={feito} rotulo={`Concluir ${titulo}`} aoClicar={aoMarcar} />
    </div>
  )
}

function saudacao(d: Date): string {
  const h = d.getHours()
  return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

function textoTempoCurto(min: number): string {
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`
}

/** Tarefa: desliza para o lado e abre "Mudar data". Outros itens: linha normal. */
function Linha({ tarefa, aoDeslizar, className = '', children }: { tarefa: Tarefa | null; aoDeslizar: (t: Tarefa) => void; className?: string; children: ReactNode }) {
  if (!tarefa) return <li className={`item ${className}`}>{children}</li>
  return <LinhaDeslizar className={className} aoDeslizar={() => aoDeslizar(tarefa)}>{children}</LinhaDeslizar>
}

const sinal = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const NOME_TIPO: Record<string, string> = { atraso: '⏰ Atraso: ', falha: '✖ Não feito: ' }

/** v6: extrato do dia, para ver o que mexeu no HP, no MP e no XP. */
function Extrato({ lancamentos, inicio, qualidade }: {
  lancamentos: Lancamento[]; inicio: { hp: number; mp: number; base: number; divida: number; checkin: boolean }; qualidade: number | null | undefined
}) {
  const [aberto, setAberto] = useState(true)
  const linhas = [...lancamentos].filter((l) => l.xp || l.hp || l.mp).reverse()
  const tot = lancamentos.reduce((s, l) => ({ xp: s.xp + l.xp, hp: s.hp + l.hp, mp: s.mp + l.mp }), { xp: 0, hp: 0, mp: 0 })
  const valores = (x: { xp: number; hp: number; mp: number }) => (
    <span className="ext-valores">
      {x.xp ? <span className={x.xp < 0 ? 'neg' : 'pos'}>{sinal(x.xp)} XP </span> : null}
      {x.hp ? <span className={x.hp < 0 ? 'neg' : 'pos'}>{sinal(x.hp)} HP </span> : null}
      {x.mp ? <span className={x.mp < 0 ? 'neg' : 'pos'}>{sinal(x.mp)} MP</span> : null}
    </span>
  )
  const q = qualidade != null ? QUALIDADES[qualidade] : null
  return (
    <Caixa titulo="📜 EXTRATO DE HOJE">
      <button className="btn btn-link" onClick={() => setAberto((x) => !x)} aria-expanded={aberto}>
        {aberto ? '▴' : '▾'} Hoje até agora: {valores(tot)}{!tot.xp && !tot.hp && !tot.mp ? 'nada ainda' : ''}
      </button>
      {aberto && (
        <ul className="extrato">
          {linhas.map((l, i) => (
            <li key={`${l.ref}-${l.tipo}-${i}`}>
              <span><span className="ext-hora">{hora(l.quando)}</span>{NOME_TIPO[l.tipo] ?? ''}{l.titulo || '—'}{l.mods.includes('buff') ? ' ★' : ''}</span>
              {valores(l)}
            </li>
          ))}
          <li>
            <span>🌙 Começo do dia{q ? ` · sono ${q.nome.toLowerCase()} ${q.emoji}` : ' · sem check-in (valor padrão)'}</span>
            <span className="ext-valores">{inicio.hp} HP · {inicio.mp} MP</span>
          </li>
          {inicio.divida > 0 && (
            <li>
              <span>🛌 Dívida de sono: {inicio.divida} {inicio.divida === 1 ? 'noite' : 'noites'} (cada noite boa paga 1)</span>
              <span className="ext-valores neg">−{inicio.divida * DIVIDA_POR_NOITE} HP/MP</span>
            </li>
          )}
        </ul>
      )}
    </Caixa>
  )
}
