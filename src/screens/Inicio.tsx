import { useEffect } from 'react'
import { useStore } from '../lib/store'
import { agoraEProximo, itensDoDia } from '../lib/agenda'
import { buffAtivo, energiaHoje, humor, nivelDe, rotinaDoDia, sentimento, sequencia, ENERGIA_MAX } from '../lib/game'
import { px, hora, inicioSemana, isoDia, minutosAte, textoTempo, dataBonita } from '../lib/dates'
import { Barra, Caixa, Check, Vazio } from '../components/ui'
import { Sprite } from '../components/Sprite'
import type { Aba } from '../components/Nav'
import { PainelRotinas } from './Rotinas'
import { useCristais } from './Heroi'

export function Inicio({ irPara }: { irPara: (a: Aba) => void }) {
  const { heroi, missoes, compromissos, conclusoes, tarefas, humores, escudos, pontos, xpTotal, recompensa,
    alternarMissao, alternarCompromisso, alternarTarefa, alternarEscudo, pedirHumor, pedidoHumor } = useStore()
  const hoje = isoDia()
  const cristais = useCristais()

  // Pergunta de humor do dia: uma vez por dia, ao abrir o app (pode pular).
  useEffect(() => {
    const jaRespondeu = humores.some((h) => h.dia === hoje && h.origem === 'diario')
    if (!jaRespondeu && localStorage.getItem('humor-diario') !== hoje && !pedidoHumor) pedirHumor('diario')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoje])

  if (!heroi) return null
  const agora = new Date()
  const { hp, mp } = energiaHoje(pontos, hoje)
  const lv = nivelDe(xpTotal)
  const h = humor(hp, mp)
  const streak = sequencia(pontos, agora, escudos)
  const buff = buffAtivo(tarefas)
  const recuperacao = escudos.includes(hoje)
  const humorHoje = humores.find((x) => x.dia === hoje)

  const itens = itensDoDia(hoje, missoes, compromissos, conclusoes, tarefas)
  const { atual, proximo } = agoraEProximo(itens, agora)
  const habitos = missoes.filter((m) => rotinaDoDia(m, hoje))
  const feitos = new Set(conclusoes.filter((c) => c.dia === hoje && c.missao_id).map((c) => c.missao_id))
  const curtas = tarefas.filter((t) => !t.concluida_em && t.prazo === 'curto')
    .sort((a, b) => a.prioridade - b.prioridade || (a.data_limite ?? '9').localeCompare(b.data_limite ?? '9'))

  const semana = isoDia(inicioSemana())
  const xpSemana = pontos.filter((c) => c.dia >= semana).reduce((s, c) => s + c.xp, 0)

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
            <Sprite classe={heroi.classe} tamanho={84} pulando={!recuperacao} />
            <span className="humor">{humorHoje ? sentimento(humorHoje.sentimento).emoji : h.emoji}</span>
          </div>
        </div>
        <div className="chips">
          <span className="chip">🔥 {streak} {streak === 1 ? 'dia seguido' : 'dias seguidos'}</span>
          <span className="chip">💎 {cristais}</span>
          {buff && <span className="chip chip-buff">★ +25% XP até {hora(buff)}</span>}
          {recuperacao && <span className="chip chip-escudo">🛡 Recuperação</span>}
        </div>
      </Caixa>

      {recuperacao ? (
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

      <Caixa titulo="ROTINAS DE HOJE">
        <PainelRotinas />
      </Caixa>

      <Caixa titulo={atual?.tipo === 'compromisso' ? '🛡 EM COMPROMISSO' : 'AGORA'}>
        {atual ? (
          <ItemAgora titulo={atual.titulo} sub={`até ${hora(atual.fim)}${atual.tipo === 'compromisso' ? ' · Escudo de Compromisso: o resto pode esperar' : ''}`} destaque feito={atual.feito}
            aoMarcar={() => (atual.tipo === 'compromisso' ? alternarCompromisso(atual.id, hoje) : atual.tipo === 'tarefa' ? alternarTarefa(atual.id) : alternarMissao(atual.id, hoje))} />
        ) : proximo ? (
          <ItemAgora titulo={proximo.titulo} sub={`${hora(proximo.inicio)} · ${textoTempo(minutosAte(proximo.inicio, agora))}`} feito={false}
            aoMarcar={() => (proximo.tipo === 'compromisso' ? alternarCompromisso(proximo.id, hoje) : proximo.tipo === 'tarefa' ? alternarTarefa(proximo.id) : alternarMissao(proximo.id, hoje))} />
        ) : (
          <Vazio>Nada com horário pelo resto do dia. Respira. 🌿</Vazio>
        )}
        {atual && proximo && <p className="depois">Depois: <b>{proximo.titulo}</b> às {hora(proximo.inicio)}</p>}
        <button className="btn btn-link" onClick={() => irPara('calendario')}>Ver calendário ▶</button>
      </Caixa>

      {!recuperacao && (
        <Caixa titulo={`TAREFAS DE CURTO PRAZO · ${curtas.length}`}>
          {curtas.length === 0 ? (
            <Vazio>Nada pendente. <button className="btn-inline" onClick={() => irPara('tarefas')}>Anotar tarefa</button></Vazio>
          ) : (
            <ul className="lista">
              {curtas.slice(0, 4).map((t) => (
                <li key={t.id} className="item">
                  <span className={`prio p${t.prioridade}`}>{'!'.repeat(4 - t.prioridade)}</span>
                  <span className="item-titulo">{t.titulo}{t.data_limite && <small> · até {t.data_limite.slice(8, 10)}/{t.data_limite.slice(5, 7)}</small>}</span>
                  <Check marcado={false} rotulo={`Concluir ${t.titulo}`} aoClicar={() => alternarTarefa(t.id)} />
                </li>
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
                <span className={`tag ${m.energia}`}>{m.energia === 'hp' ? '♥' : '✦'}</span>
                <span className="item-titulo">{m.titulo}{m.horario && <small> · {m.horario.slice(0, 5)}</small>}</span>
                <Check marcado={feitos.has(m.id)} rotulo={`Concluir ${m.titulo}`} aoClicar={() => alternarMissao(m.id, hoje)} />
              </li>
            ))}
          </ul>
        </Caixa>
      )}

      {recompensa && !recompensa.resgatada_em && (
        <Caixa titulo="RECOMPENSA DA SEMANA">
          <p className="recompensa-titulo">🎁 {recompensa.titulo}</p>
          <Barra rotulo="XP" valor={Math.min(xpSemana, recompensa.meta_xp)} max={recompensa.meta_xp} tipo="xp" />
        </Caixa>
      )}
    </div>
  )
}

function ItemAgora({ titulo, sub, destaque = false, feito, aoMarcar }: { titulo: string; sub: string; destaque?: boolean; feito: boolean; aoMarcar: () => void }) {
  return (
    <div className={`agora ${destaque ? 'destaque' : ''}`}>
      <span className="cursor">▶</span>
      <div className="agora-texto">
        <strong>{titulo}</strong>
        <small>{sub}</small>
      </div>
      <Check marcado={feito} rotulo={`Concluir ${titulo}`} aoClicar={aoMarcar} />
    </div>
  )
}

function saudacao(d: Date): string {
  const h = d.getHours()
  return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}
