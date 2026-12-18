import { useEffect, useState } from 'react'
import type { Alvo, Peso } from '../lib/motor'
import { DANO_FALHA, GASTOS_RAPIDOS, PESO_NOME, XP_POR_PESO, dividir } from '../lib/motor'
import type { Config, Repete } from '../lib/types'
import { gastoSugerido, perfilDe, recuperaDe } from '../lib/classes'
import { DIAS_CURTOS } from '../lib/dates'
import { OPCOES_REPETE, textoDuracao } from '../lib/repete'
import { LISTA_TIPOS, TIPOS, aprenderTipo, detectarTipo, type TipoTarefa } from '../lib/tipos'

/** Atalhos de repetição + seletor de dias da semana. */
export function SeletorRepete({ repete, dias, aoMudar }: { repete: Repete; dias: number[]; aoMudar: (r: Repete, d: number[]) => void }) {
  const alterna = (d: number) => {
    const novo = dias.includes(d) ? dias.filter((x) => x !== d) : [...dias, d].sort()
    aoMudar(novo.length ? 'dias' : null, novo)
  }
  return (
    <div className="campo">
      <span>Repetir</span>
      <div className="pilulas">
        {OPCOES_REPETE.map((o) => {
          const on = (o.id === 'nao' && !repete) || o.id === repete
          return (
            <button key={o.id} type="button" className={`pilula ${on ? 'on' : ''}`}
              onClick={() => aoMudar(o.id === 'nao' ? null : o.id, o.id === 'dias' ? (dias.length ? dias : [new Date().getDay()]) : [])}>
              {o.id === 'nao' ? '✕ ' : '🔁 '}{o.nome}
            </button>
          )
        })}
      </div>
      {repete === 'dias' && (
        <>
          <div className="dias">
            {DIAS_CURTOS.map((l, i) => <button key={i} type="button" className={dias.includes(i) ? 'on' : ''} onClick={() => alterna(i)}>{l}</button>)}
          </div>
          <div className="pilulas">
            <button type="button" className="pilula mini" onClick={() => aoMudar('dias', [1, 2, 3, 4, 5])}>Seg–Sex</button>
            <button type="button" className="pilula mini" onClick={() => aoMudar('dias', [0, 6])}>Fim de semana</button>
            <button type="button" className="pilula mini" onClick={() => aoMudar('dias', [0, 1, 2, 3, 4, 5, 6])}>Todo dia</button>
          </div>
        </>
      )}
    </div>
  )
}

const ATALHOS = [15, 30, 45, 60, 90, 120, 180]

/** Duração livre (horas + minutos) com atalhos; mostra quando termina. */
export function SeletorDuracao({ minutos, aoMudar, horaInicio, opcional = false }: { minutos: number; aoMudar: (m: number) => void; horaInicio?: string; opcional?: boolean }) {
  const h = Math.floor(minutos / 60), m = minutos % 60
  let fim = ''
  if (horaInicio && minutos > 0) {
    const [hh, mm] = horaInicio.split(':').map(Number)
    const t = hh * 60 + mm + minutos
    fim = `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}${t >= 1440 ? ' (dia seguinte)' : ''}`
  }
  return (
    <div className="campo">
      <span>Duração{opcional ? ' (opcional)' : ''}</span>
      <div className="pilulas">
        {opcional && <button type="button" className={`pilula ${minutos === 0 ? 'on' : ''}`} onClick={() => aoMudar(0)}>Sem duração</button>}
        {ATALHOS.map((n) => <button key={n} type="button" className={`pilula ${minutos === n ? 'on' : ''}`} onClick={() => aoMudar(n)}>{textoDuracao(n)}</button>)}
      </div>
      <div className="duracao-livre">
        <label><input type="number" inputMode="numeric" min={0} max={23} value={h} onChange={(e) => aoMudar(Math.min(23, Math.max(0, Number(e.target.value) || 0)) * 60 + m)} /> h</label>
        <label><input type="number" inputMode="numeric" min={0} max={59} step={5} value={m} onChange={(e) => aoMudar(h * 60 + Math.min(59, Math.max(0, Number(e.target.value) || 0)))} /> min</label>
        {fim && <span className="termina">⏱ termina às <b>{fim}</b></span>}
      </div>
    </div>
  )
}

// ===== v5: atributo, peso e tolerância (escolha em 1 toque; tolerância fica recolhida) =====

const TOLERANCIAS = [0, 15, 30, 60, 120, 180, 360] as const
export const textoTolerancia = (m: number) => (m === 0 ? 'sem tolerância' : m < 60 ? `${m} min` : `${m / 60} h`)

export function SeletorAlvo({ alvo, aoMudar, recupera = false }: { alvo: Alvo; aoMudar: (a: Alvo) => void; recupera?: boolean }) {
  return (
    <div className="campo">
      <span>{recupera ? 'Recupera' : 'Cansa'}</span>
      <div className="segmentos">
        <button type="button" className={alvo === 'hp' ? 'on hp' : ''} onClick={() => aoMudar('hp')}>♥ Corpo<br /><small>HP</small></button>
        <button type="button" className={alvo === 'mp' ? 'on mp' : ''} onClick={() => aoMudar('mp')}>✦ Mente<br /><small>MP</small></button>
        <button type="button" className={alvo === 'ambos' ? 'on ambos' : ''} onClick={() => aoMudar('ambos')}>♥✦ Ambos<br /><small>50/50</small></button>
      </div>
    </div>
  )
}

export function SeletorPeso({ peso, tolerancia, temHorario, aoMudar, soTolerancia = false }: {
  peso: Peso; tolerancia: number; temHorario: boolean; aoMudar: (p: Peso, tol: number) => void
  /** Passo a passo: o peso vem de cada passo; aqui só a tolerância. */
  soTolerancia?: boolean
}) {
  const [abrir, setAbrir] = useState(false)
  return (
    <div className="campo">
      <span>{soTolerancia ? 'Tolerância' : 'Importância'}</span>
      {!soTolerancia && <div className="segmentos peso">
        {([1, 2, 3, 4] as const).map((p) => (
          <button key={p} type="button" className={peso === p ? `on peso-${p}` : ''} onClick={() => aoMudar(p, tolerancia)}>
            {PESO_NOME[p]}<br /><small>+{XP_POR_PESO[p]} XP</small>
          </button>
        ))}
      </div>}
      <small className="dica">
        {soTolerancia ? 'Cada passo que atrasar perde conforme o próprio peso.' : peso === 4 ? '🔒 Crítico: o escudo não protege e "não vou hoje" não livra.' : `Se não fizer: −${DANO_FALHA[peso]} XP.`}{' '}
        <button type="button" className="btn-inline" onClick={() => setAbrir((x) => !x)}>
          ⏳ Tolerância: {textoTolerancia(tolerancia)}{temHorario ? ' depois do horário' : ' depois do fim do dia'} {abrir ? '▴' : '▾'}
        </button>
      </small>
      {abrir && (
        <div className="pilulas">
          {TOLERANCIAS.map((t) => (
            <button key={t} type="button" className={`pilula ${tolerancia === t ? 'on' : ''}`} onClick={() => { aoMudar(peso, t); setAbrir(false) }}>
              {textoTolerancia(t)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** v6: quantos pontos de energia isso gasta. Quem decide é a pessoa (0 = não gasta). */
export function SeletorGasto({ gasto, alvo, aoMudar, recupera = false, aoRecuperar, sugerido = false }: {
  gasto: number; alvo: Alvo; aoMudar: (g: number) => void; recupera?: boolean
  /** v6 etapa 5: escolher se o item gasta ou recupera. */
  aoRecuperar?: (r: boolean) => void
  /** O valor veio da sugestão da classe (a pessoa ainda não mexeu). */
  sugerido?: boolean
}) {
  const { hp, mp } = dividir(alvo, gasto)
  const s = recupera ? '+' : '−'
  const texto = gasto === 0 ? (recupera ? 'não mexe na energia' : 'não gasta energia') : [hp ? `${s}${hp} HP` : '', mp ? `${s}${mp} MP` : ''].filter(Boolean).join(' · ')
  return (
    <div className="campo">
      <span>{recupera ? 'Quanto recupera?' : 'Quanto gasta?'}</span>
      {aoRecuperar && (
        <div className="segmentos">
          <button type="button" className={!recupera ? 'on' : ''} onClick={() => aoRecuperar(false)}>➖ Gasta</button>
          <button type="button" className={recupera ? 'on' : ''} onClick={() => aoRecuperar(true)}>➕ Recupera</button>
        </div>
      )}
      <div className="pilulas">
        {GASTOS_RAPIDOS.map((g) => (
          <button key={g} type="button" className={`pilula ${gasto === g ? 'on' : ''}`} onClick={() => aoMudar(g)}>{g === 0 ? 'Nada' : g}</button>
        ))}
        <input className="gasto-num" type="number" min={0} max={100} inputMode="numeric" aria-label="Outro valor"
          value={gasto} onChange={(e) => aoMudar(Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))))} />
      </div>
      <small className="dica">{texto}.{sugerido ? ' Sugestão da sua classe: mude se quiser.' : ` Você decide: com o tempo dá para perceber o que realmente ${recupera ? 'te recarrega' : 'te cansa'}.`}</small>
    </div>
  )
}

/** v6 etapa 3: tipo da atividade. Descoberto pelo título; tocar num tipo corrige (e o app lembra as palavras). */
export function SeletorTipo({ tipo, auto, aoMudar }: { tipo: TipoTarefa | null; auto: boolean; aoMudar: (t: TipoTarefa | null) => void }) {
  return (
    <div className="campo">
      <span>Tipo</span>
      <div className="pilulas">
        {LISTA_TIPOS.map((t) => (
          <button key={t} type="button" className={`pilula mini ${tipo === t ? 'on' : ''}`} onClick={() => aoMudar(tipo === t ? null : t)}>
            {TIPOS[t].emoji} {TIPOS[t].nome}
          </button>
        ))}
      </div>
      <small className="dica">
        {tipo && auto ? 'Descobri pelo título. Errei? Toque no certo e eu aprendo. ' : !tipo ? 'Não reconheci pelo título: escolha se quiser. ' : ''}
        {tipo && TIPOS[tipo].recupera ? 'Este tipo RECUPERA energia.' : tipo ? 'Este tipo gasta energia.' : ''}
      </small>
    </div>
  )
}

/**
 * Estado do tipo num formulário: detecta pelo título enquanto a pessoa não escolher, e já ajusta o "Cansa".
 * Etapa 5: gasta ou recupera (escolha da pessoa; senão pelo tipo e pela preferência social do teste) e,
 * em item novo, sugere o gasto pela classe até a pessoa mexer no número.
 * `aprender()` devolve as correções novas para guardar (ou null se não houve correção).
 */
export function useTipo(o: {
  titulo: string; inicial: TipoTarefa | null | undefined; recuperaInicial: boolean | null | undefined; config: Config | undefined
  alvo: Alvo; setAlvo: (a: Alvo) => void; editando: boolean; gasto: number; setGasto: (g: number) => void
}) {
  const correcoes = o.config?.tipo_palavras
  const [tipo, setTipo] = useState<TipoTarefa | null>(o.inicial ?? null)
  const [manual, setManual] = useState(!!o.inicial)
  const [alvoManual, setAlvoManual] = useState(o.editando)
  const [rec, setRec] = useState<boolean | null>(o.recuperaInicial ?? null)
  const [gastoManual, setGastoManual] = useState(o.editando)
  const perfil = perfilDe(o.config)
  useEffect(() => {
    if (manual) return
    const t = detectarTipo(o.titulo, correcoes)
    setTipo(t)
    if (t && !alvoManual && TIPOS[t].alvo !== o.alvo) o.setAlvo(TIPOS[t].alvo)
  }, [o.titulo, manual]) // eslint-disable-line react-hooks/exhaustive-deps
  const sugestao = gastoManual ? null : gastoSugerido(tipo, perfil)
  useEffect(() => {
    if (sugestao != null && sugestao !== o.gasto) o.setGasto(sugestao)
  }, [sugestao]) // eslint-disable-line react-hooks/exhaustive-deps
  return {
    tipo, auto: !manual,
    recupera: recuperaDe(rec, tipo, o.config),
    /** Valor a gravar: null = automático. */
    recuperaGravar: rec,
    sugerido: sugestao != null && sugestao === o.gasto,
    escolher: (t: TipoTarefa | null) => { setManual(true); setTipo(t); if (t) o.setAlvo(TIPOS[t].alvo) },
    mudarAlvo: (a: Alvo) => { setAlvoManual(true); o.setAlvo(a) },
    mudarGasto: (g: number) => { setGastoManual(true); o.setGasto(g) },
    mudarRecupera: (r: boolean) => setRec(r),
    aprender: (): Record<string, TipoTarefa> | null => {
      if (!manual || !tipo || detectarTipo(o.titulo, correcoes) === tipo) return null
      return aprenderTipo(o.titulo, tipo, correcoes)
    },
  }
}
