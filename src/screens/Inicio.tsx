import { useStore } from '../lib/store'
import { agoraEProximo, itensDoDia } from '../lib/agenda'
import { buffAtivo, energiaHoje, humor, nivelDe, rotinaDoDia, sequencia, ENERGIA_MAX } from '../lib/game'
import { px, hora, inicioSemana, isoDia, minutosAte, textoTempo, dataBonita } from '../lib/dates'
import { Barra, Caixa, Check, Vazio } from '../components/ui'
import { Sprite } from '../components/Sprite'
import type { Aba } from '../components/Nav'
import { CartaoAgua, RemediosHoje } from './Alquimia'

export function Inicio({ irPara }: { irPara: (a: Aba) => void }) {
  const { heroi, missoes, compromissos, conclusoes, pontos, xpTotal, recompensa, alternarMissao, alternarCompromisso } = useStore()
  if (!heroi) return null
  const hoje = isoDia()
  const agora = new Date()
  const { hp, mp } = energiaHoje(pontos, hoje)
  const lv = nivelDe(xpTotal)
  const h = humor(hp, mp)
  const streak = sequencia(pontos)
  const buff = buffAtivo(missoes)

  const itens = itensDoDia(hoje, missoes, compromissos, conclusoes)
  const { atual, proximo } = agoraEProximo(itens, agora)
  const rotinas = missoes.filter((m) => rotinaDoDia(m, hoje))
  const feitas = new Set(conclusoes.filter((c) => c.dia === hoje && c.missao_id).map((c) => c.missao_id))
  const nFeitas = rotinas.filter((m) => feitas.has(m.id)).length
  const pendentes = rotinas.filter((m) => !feitas.has(m.id))

  const semana = isoDia(inicioSemana())
  const xpSemana = pontos.filter((c) => c.dia >= semana).reduce((s, c) => s + c.xp, 0)

  return (
    <div className="tela">
      <header className="topo">
        <h1>{px(dataBonita(agora).toUpperCase())}</h1>
        <p className="sub">{saudacao(agora)}, {heroi.nome}!</p>
      </header>

      {/* Painel de status estilo batalha */}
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
            <Sprite classe={heroi.classe} tamanho={88} pulando />
            <span className="humor">{h.emoji}</span>
          </div>
        </div>
        <div className="chips">
          <span className="chip">🔥 {streak} {streak === 1 ? 'dia seguido' : 'dias seguidos'}</span>
          {buff && <span className="chip chip-buff">★ +25% XP até {hora(buff)}</span>}
        </div>
      </Caixa>

      <Caixa escura>
        <p className="dialogo">{heroi.nome.toUpperCase()} {h.frase}</p>
      </Caixa>

      {/* Agora / próximo — o mais importante para não perder a hora */}
      <Caixa titulo="AGORA">
        {atual ? (
          <ItemAgora titulo={atual.titulo} sub={`até ${hora(atual.fim)}`} destaque feito={atual.feito}
            aoMarcar={() => (atual.tipo === 'compromisso' ? alternarCompromisso(atual.id, hoje) : alternarMissao(atual.id, hoje))} />
        ) : proximo ? (
          <ItemAgora titulo={proximo.titulo} sub={`${hora(proximo.inicio)} · ${textoTempo(minutosAte(proximo.inicio, agora))}`} feito={false}
            aoMarcar={() => (proximo.tipo === 'compromisso' ? alternarCompromisso(proximo.id, hoje) : alternarMissao(proximo.id, hoje))} />
        ) : (
          <Vazio>Nada com horário pelo resto do dia. Respira. 🌿</Vazio>
        )}
        {atual && proximo && <p className="depois">Depois: <b>{proximo.titulo}</b> às {hora(proximo.inicio)}</p>}
        <button className="btn btn-link" onClick={() => irPara('agenda')}>Ver agenda completa ▶</button>
      </Caixa>

      <Caixa titulo={`MISSÕES DE HOJE · ${nFeitas}/${rotinas.length}`}>
        {rotinas.length === 0 ? (
          <Vazio>Nenhuma rotina para hoje. <button className="btn-inline" onClick={() => irPara('missoes')}>Criar missão</button></Vazio>
        ) : pendentes.length === 0 ? (
          <Vazio>Todas cumpridas! 🏆 Você mandou bem hoje.</Vazio>
        ) : (
          <ul className="lista">
            {pendentes.slice(0, 5).map((m) => (
              <li key={m.id} className="item">
                <span className={`tag ${m.energia}`}>{m.energia === 'hp' ? '♥' : '✦'}</span>
                <span className="item-titulo">{m.titulo}{m.horario && <small> · {m.horario.slice(0, 5)}</small>}</span>
                <Check marcado={false} rotulo={`Concluir ${m.titulo}`} aoClicar={() => alternarMissao(m.id, hoje)} />
              </li>
            ))}
            {pendentes.length > 5 && <li className="mais" onClick={() => irPara('missoes')}>+{pendentes.length - 5} missões…</li>}
          </ul>
        )}
      </Caixa>

      <RemediosHoje semVazio />
      <CartaoAgua compacto />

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
