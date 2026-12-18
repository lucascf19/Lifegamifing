import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { isoDia } from '../lib/dates'
import { motorHoje, motorLigado } from '../lib/motorApp'
import {
  MAX_NIVEL, METAS_XP, NOME_NIVEL_MES, SUGESTOES, doPeriodo, fimPeriodo, inicioPeriodo, precisaRenovar,
  progresso, semanasBoas, validarDegraus, xpDaSemana, type XpDoDia,
} from '../lib/recompensas'
import type { MetaRecompensa, PeriodoRecompensa } from '../lib/types'
import { Barra, Caixa, Modal } from './ui'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const nomeMes = (inicio: string) => MESES[Number(inicio.slice(5, 7)) - 1]
const diaMes = (dia: string) => `${Number(dia.slice(8))}/${dia.slice(5, 7)}`

/** Tudo que as telas precisam saber sobre as recompensas agora. */
export function useRecompensas() {
  const store = useStore()
  const { heroi, metas, pontos } = store
  const hoje = isoDia()
  return useMemo(() => {
    // XP de recompensa por dia: Modo RPG (dias de escudo também contam) ou os pontos gravados.
    const porPontos: Record<string, number> = {}
    for (const p of pontos) porPontos[p.dia] = (porPontos[p.dia] ?? 0) + p.xp
    const mt = heroi && motorLigado(heroi.config) ? motorHoje({ ...store, config: heroi.config, metaAguaMl: heroi.meta_agua_ml }, new Date(), 2) : null
    const xpDoDia: XpDoDia = (dia) => (mt && dia >= mt.desdeMotor ? mt.xpPorDia[dia] ?? 0 : porPontos[dia] ?? 0)

    const semana = inicioPeriodo('semana', hoje)
    const mes = inicioPeriodo('mes', hoje)
    const xpSemana = xpDaSemana(semana, hoje, xpDoDia)
    const boas = semanasBoas(mes, metas, hoje, xpDoDia)
    const semanaAnt = precisaRenovar(metas, 'semana', semana)
    const mesAnt = precisaRenovar(metas, 'mes', mes)
    return {
      hoje, semana, mes, xpSemana, boas,
      metasSemana: doPeriodo(metas, 'semana', semana),
      metasMes: doPeriodo(metas, 'mes', mes),
      renovar: {
        semana: semanaAnt && { inicio: semanaAnt, metas: doPeriodo(metas, 'semana', semanaAnt), xp: xpDaSemana(semanaAnt, hoje, xpDoDia) },
        mes: mesAnt && { inicio: mesAnt, metas: doPeriodo(metas, 'mes', mesAnt), boas: semanasBoas(mesAnt, metas, hoje, xpDoDia).length },
      },
    }
  }, [heroi, metas, pontos, hoje, store.conclusoes, store.tarefas, store.escudos])
}

type Rec = ReturnType<typeof useRecompensas>

function LinhaMeta({ m, tem, precisa, conseguiu, podeResgatar }: { m: MetaRecompensa; tem: number; precisa: number; conseguiu: boolean; podeResgatar: boolean }) {
  const { resgatarMeta } = useStore()
  const rotulo = m.periodo === 'semana' ? `${m.nivel}º` : `${m.nivel}ª`
  return (
    <div className={`meta-rec ${m.resgatada_em ? 'meta-rec-feita' : ''}`}>
      <small className="meta-rec-tipo">{m.periodo === 'semana' ? `Semana · ${m.nivel}º degrau · ${m.meta_xp} XP` : `Mês · ${NOME_NIVEL_MES(m.nivel)}`}</small>
      <p className="recompensa-titulo">{m.resgatada_em ? '✔' : conseguiu ? '🎁' : '🔒'} {m.titulo}</p>
      {m.resgatada_em ? (
        <p className="sub-claro">Resgatada!</p>
      ) : (
        <>
          <Barra rotulo={rotulo} valor={tem} max={precisa} tipo="xp" semNumero={m.periodo === 'mes'} />
          {conseguiu && podeResgatar ? (
            <button className="btn btn-principal" onClick={() => resgatarMeta(m)}>🎁 RESGATAR</button>
          ) : m.periodo === 'semana' ? (
            <p className="sub-claro">Faltam {precisa - tem} XP.</p>
          ) : (
            <p className="sub-claro">{NOME_NIVEL_MES(m.nivel)} · você tem {tem}.</p>
          )}
        </>
      )}
    </div>
  )
}

/** "A semana/o mês acabou": mostra como foi e pergunta se renova ou troca. */
function Renovar({ periodo, rec, aoTrocar }: { periodo: PeriodoRecompensa; rec: Rec; aoTrocar: () => void }) {
  const { renovarMetas, resgatarMeta } = useStore()
  const r = periodo === 'semana' ? rec.renovar.semana : rec.renovar.mes
  if (!r) return null
  const atual = periodo === 'semana' ? rec.semana : rec.mes
  const tem = periodo === 'semana' ? (r as { xp: number }).xp : (r as { boas: number }).boas
  const ganhas = r.metas.filter((m) => progresso(m, tem, tem).conseguiu)
  return (
    <div className="renovar">
      <p className="dialogo">{periodo === 'semana' ? '🗓 A SEMANA ACABOU!' : `🏆 ${nomeMes(r.inicio).toUpperCase()} ACABOU!`}</p>
      <p className="sub-claro">
        {periodo === 'semana' ? `Você fez ${tem} XP.` : `Você fez ${tem} ${tem === 1 ? 'semana boa' : 'semanas boas'}.`}{' '}
        {ganhas.length ? `Conquistou ${ganhas.length} de ${r.metas.length}. 🎉` : 'Não deu desta vez, e tudo bem.'}
      </p>
      {ganhas.filter((m) => !m.resgatada_em).map((m) => (
        <button key={m.id} className="btn btn-principal" onClick={() => resgatarMeta(m)}>🎁 RESGATAR: {m.titulo}</button>
      ))}
      <div className="linha">
        <button className="btn btn-principal" onClick={() => renovarMetas(periodo, r.inicio, atual)}>🔁 RENOVAR</button>
        <button className="btn" onClick={aoTrocar}>✏ Trocar</button>
      </div>
    </div>
  )
}

/** Painel completo (tela Herói) ou resumo (tela Início). */
export function PainelRecompensas({ resumo = false }: { resumo?: boolean }) {
  const rec = useRecompensas()
  const [editar, setEditar] = useState<PeriodoRecompensa | null>(null)
  const [ideias, setIdeias] = useState(false)
  const { metasSemana, metasMes, xpSemana, boas } = rec
  const semRenovar = !rec.renovar.semana && !rec.renovar.mes
  const ideiasN = useStore().ideias.length

  if (resumo) {
    // Início: só o que importa agora (renovar, ou o próximo degrau de cada período).
    const proxS = metasSemana.find((m) => !m.resgatada_em)
    const proxM = metasMes.find((m) => !m.resgatada_em)
    if (semRenovar && !proxS && !proxM) return null
    return (
      <Caixa titulo="RECOMPENSAS">
        <Renovar periodo="semana" rec={rec} aoTrocar={() => setEditar('semana')} />
        <Renovar periodo="mes" rec={rec} aoTrocar={() => setEditar('mes')} />
        {proxS && <LinhaMeta m={proxS} {...progresso(proxS, xpSemana, boas.length)} podeResgatar />}
        {proxM && <LinhaMeta m={proxM} {...progresso(proxM, xpSemana, boas.length)} podeResgatar />}
        {editar && <EditorMetas periodo={editar} inicio={editar === 'semana' ? rec.semana : rec.mes} aoFechar={() => setEditar(null)} />}
      </Caixa>
    )
  }

  return (
    <>
      <Caixa titulo="RECOMPENSAS DA SEMANA">
        <Renovar periodo="semana" rec={rec} aoTrocar={() => setEditar('semana')} />
        {metasSemana.length ? (
          <>
            <p className="sub-claro">{xpSemana} XP até agora · a semana fecha domingo ({diaMes(fimPeriodo('semana', rec.semana))}).</p>
            {metasSemana.map((m) => <LinhaMeta key={m.id} m={m} {...progresso(m, xpSemana, boas.length)} podeResgatar />)}
          </>
        ) : !rec.renovar.semana && (
          <p className="sub-claro">Até {MAX_NIVEL.semana} degraus: o mesmo XP enche todos. Ex.: 300 XP = um café especial, 600 = pizza, 1000 = cinema.</p>
        )}
        <button className={metasSemana.length ? 'btn btn-link' : 'btn btn-principal'} onClick={() => setEditar('semana')}>
          {metasSemana.length ? 'Editar recompensas da semana' : 'Definir recompensas da semana'}
        </button>
      </Caixa>

      <Caixa titulo="RECOMPENSAS DO MES">
        <Renovar periodo="mes" rec={rec} aoTrocar={() => setEditar('mes')} />
        <p className="sub-claro">
          Semana boa = bateu o 1º degrau da semana. {nomeMes(rec.mes)[0].toUpperCase() + nomeMes(rec.mes).slice(1)}: {boas.length} {boas.length === 1 ? 'semana boa' : 'semanas boas'}
          {boas.length ? ` (${boas.map((b) => diaMes(b.dia)).join(', ')})` : ''}.
        </p>
        {metasMes.map((m) => <LinhaMeta key={m.id} m={m} {...progresso(m, xpSemana, boas.length)} podeResgatar />)}
        <button className={metasMes.length ? 'btn btn-link' : 'btn btn-principal'} onClick={() => setEditar('mes')}>
          {metasMes.length ? 'Editar recompensas do mês' : 'Definir recompensas do mês'}
        </button>
      </Caixa>

      <Caixa titulo="IDEIAS DE RECOMPENSA">
        <p className="sub-claro">Teve uma ideia de recompensa? Anote para usar nas próximas semanas.</p>
        <button className="btn" onClick={() => setIdeias(true)}>💡 Abrir bloco de ideias{ideiasN ? ` (${ideiasN})` : ''}</button>
      </Caixa>

      {editar && <EditorMetas periodo={editar} inicio={editar === 'semana' ? rec.semana : rec.mes} aoFechar={() => setEditar(null)} />}
      {ideias && <BlocoIdeias aoFechar={() => setIdeias(false)} />}
    </>
  )
}

/** Escolher uma ideia já anotada (ou uma sugestão) para preencher um campo. */
function EscolherIdeia({ aoEscolher }: { aoEscolher: (t: string) => void }) {
  const { ideias } = useStore()
  const lista = ideias.length ? ideias.map((i) => i.titulo) : SUGESTOES
  return (
    <div className="chips ideias-chips">
      {!ideias.length && <small className="sub-claro">Sugestões (anote as suas no bloco de ideias):</small>}
      {lista.map((t) => <button key={t} type="button" className="chip chip-ideia" onClick={() => aoEscolher(t)}>{t}</button>)}
    </div>
  )
}

export function EditorMetas({ periodo, inicio, aoFechar }: { periodo: PeriodoRecompensa; inicio: string; aoFechar: () => void }) {
  const { metas, salvarMetas, salvarIdeia, ideias } = useStore()
  const anteriores = doPeriodo(metas, periodo, inicio)
  const max = MAX_NIVEL[periodo]
  const [linhas, setLinhas] = useState(() => Array.from({ length: max }, (_, i) => {
    const m = anteriores.find((x) => x.nivel === i + 1)
    return { titulo: m?.titulo ?? '', meta_xp: periodo === 'semana' ? m?.meta_xp ?? [300, 600, 1000][i] : null, travada: !!m?.resgatada_em }
  }))
  const [ativa, setAtiva] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const mudar = (i: number, campo: Partial<(typeof linhas)[number]>) => setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, ...campo } : l)))

  async function salvar() {
    const e = validarDegraus(linhas, periodo)
    if (e) { setErro(e); return }
    await salvarMetas(periodo, inicio, linhas.map(({ titulo, meta_xp }) => ({ titulo, meta_xp })))
    // Ideia nova escrita na hora vai para o bloco, para usar de novo depois.
    const conhecidas = new Set(ideias.map((i) => i.titulo.trim().toLowerCase()))
    for (const l of linhas) {
      const t = l.titulo.trim()
      if (t && !l.travada && !conhecidas.has(t.toLowerCase())) { conhecidas.add(t.toLowerCase()); await salvarIdeia(t) }
    }
    aoFechar()
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={periodo === 'semana' ? 'RECOMPENSAS DA SEMANA' : 'RECOMPENSAS DO MES'}>
      <div className="form">
        <p className="sub-claro">
          {periodo === 'semana'
            ? 'Até 3 degraus. O mesmo XP da semana enche todos: resgatar um não gasta XP dos outros.'
            : 'Até 4. A 1ª sai com 1 semana boa no mês, a 2ª com 2, e assim por diante.'}
        </p>
        {linhas.map((l, i) => (
          <div key={i} className="degrau">
            <label>
              {periodo === 'semana' ? `${i + 1}º degrau` : NOME_NIVEL_MES(i + 1)}{l.travada ? ' · resgatada ✔' : ''}
              <input maxLength={120} value={l.titulo} disabled={l.travada} placeholder={i === 0 ? 'Ex.: Pizza no sábado' : 'Opcional'}
                onFocus={() => setAtiva(i)} onChange={(e) => mudar(i, { titulo: e.target.value })} />
            </label>
            {periodo === 'semana' && (
              <label>
                Meta de XP
                <select value={l.meta_xp ?? 300} disabled={l.travada} onChange={(e) => mudar(i, { meta_xp: Number(e.target.value) })}>
                  {METAS_XP.map((n) => <option key={n} value={n}>{n} XP</option>)}
                </select>
              </label>
            )}
            {ativa === i && !l.travada && <EscolherIdeia aoEscolher={(t) => { mudar(i, { titulo: t }); setAtiva(null) }} />}
          </div>
        ))}
        {erro && <p className="msg">{erro}</p>}
        <button className="btn btn-principal" onClick={salvar}>▶ SALVAR</button>
      </div>
    </Modal>
  )
}

export function BlocoIdeias({ aoFechar }: { aoFechar: () => void }) {
  const { ideias, salvarIdeia, apagarIdeia } = useStore()
  const [texto, setTexto] = useState('')
  const jaTem = new Set(ideias.map((i) => i.titulo.trim().toLowerCase()))
  const add = async (t: string) => { if (t.trim() && !jaTem.has(t.trim().toLowerCase())) await salvarIdeia(t) }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="BLOCO DE IDEIAS">
      <div className="form">
        <p className="sub-claro">Anote aqui as recompensas que você quer. Na hora de escolher as da semana ou do mês, é só tocar numa delas.</p>
        <div className="linha">
          <input maxLength={120} value={texto} placeholder="Ex.: Comprar aquele jogo" onChange={(e) => setTexto(e.target.value)}
            onKeyDown={async (e) => { if (e.key === 'Enter' && texto.trim()) { await add(texto); setTexto('') } }} />
          <button className="btn btn-principal btn-curto" disabled={!texto.trim()} onClick={async () => { await add(texto); setTexto('') }}>+</button>
        </div>
        {ideias.length > 0 && (
          <ul className="lista-ideias">
            {ideias.map((i) => (
              <li key={i.id}><span>💡 {i.titulo}</span><button className="btn-x" aria-label={`Apagar ${i.titulo}`} onClick={() => apagarIdeia(i.id)}>×</button></li>
            ))}
          </ul>
        )}
        <p className="sub-claro">Sugestões para começar (toque para guardar):</p>
        <div className="chips">
          {SUGESTOES.filter((s) => !jaTem.has(s.toLowerCase())).map((s) => (
            <button key={s} type="button" className="chip chip-ideia" onClick={() => add(s)}>+ {s}</button>
          ))}
        </div>
      </div>
    </Modal>
  )
}
