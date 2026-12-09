import { useState } from 'react'
import { useStore } from '../lib/store'
import type { Compromisso, Energia, Missao, TipoMissao } from '../lib/types'
import { DIAS_CURTOS, isoDia, hora } from '../lib/dates'
import { DIFICULDADE_NOME, XP_POR_DIFICULDADE } from '../lib/game'
import { Modal } from '../components/ui'

export function MissaoForm({ missao, tipoInicial, aoFechar }: { missao: Missao | null; tipoInicial: TipoMissao; aoFechar: () => void }) {
  const { salvarMissao, apagarMissao } = useStore()
  const [titulo, setTitulo] = useState(missao?.titulo ?? '')
  const [tipo, setTipo] = useState<TipoMissao>(missao?.tipo ?? tipoInicial)
  const [energia, setEnergia] = useState<Energia>(missao?.energia ?? 'hp')
  const [dif, setDif] = useState<1 | 2 | 3>(missao?.dificuldade ?? 1)
  const [dias, setDias] = useState<number[]>(missao?.dias ?? [])
  const [horario, setHorario] = useState(missao?.horario?.slice(0, 5) ?? '')
  const [prazo, setPrazo] = useState(missao?.prazo ?? '')
  const [ocupado, setOcupado] = useState(false)

  const alternaDia = (d: number) => setDias((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort()))

  async function salvar() {
    if (!titulo.trim()) return
    setOcupado(true)
    try {
      await salvarMissao({
        id: missao?.id,
        titulo: titulo.trim(),
        tipo,
        energia,
        dificuldade: dif,
        dias: tipo === 'rotina' ? dias : [],
        horario: tipo === 'rotina' && horario ? horario : null,
        prazo: tipo === 'jornada' && prazo ? prazo : null,
      })
      aoFechar()
    } finally {
      setOcupado(false)
    }
  }

  async function apagar() {
    if (!missao || !confirm(`Apagar a missão "${missao.titulo}"? O XP já ganho com ela também sai.`)) return
    await apagarMissao(missao.id)
    aoFechar()
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={missao ? 'EDITAR MISSÃO' : 'NOVA MISSÃO'}>
      <div className="form">
        <label>
          O que fazer?
          <input autoFocus maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder={tipo === 'rotina' ? 'Ex.: Beber 2L de água' : 'Ex.: Entregar o TCC'} />
        </label>

        <div className="campo">
          <span>Tipo</span>
          <div className="segmentos">
            <button className={tipo === 'rotina' ? 'on' : ''} onClick={() => setTipo('rotina')}>↻ Rotina</button>
            <button className={tipo === 'jornada' ? 'on' : ''} onClick={() => setTipo('jornada')}>★ Jornada</button>
          </div>
          <small>{tipo === 'rotina' ? 'Repete nos dias escolhidos.' : 'Acontece uma vez. Ao concluir: +25% XP por 24h.'}</small>
        </div>

        <div className="campo">
          <span>Recupera</span>
          <div className="segmentos">
            <button className={energia === 'hp' ? 'on hp' : ''} onClick={() => setEnergia('hp')}>♥ HP · corpo</button>
            <button className={energia === 'mp' ? 'on mp' : ''} onClick={() => setEnergia('mp')}>✦ MP · mente</button>
          </div>
        </div>

        <div className="campo">
          <span>Dificuldade</span>
          <div className="segmentos">
            {([1, 2, 3] as const).map((n) => (
              <button key={n} className={dif === n ? 'on' : ''} onClick={() => setDif(n)}>
                {DIFICULDADE_NOME[n]}<br /><small>+{XP_POR_DIFICULDADE[n]} XP</small>
              </button>
            ))}
          </div>
        </div>

        {tipo === 'rotina' ? (
          <>
            <div className="campo">
              <span>Dias (nenhum = todo dia)</span>
              <div className="dias">
                {DIAS_CURTOS.map((l, i) => (
                  <button key={i} className={dias.includes(i) ? 'on' : ''} onClick={() => alternaDia(i)}>{l}</button>
                ))}
              </div>
            </div>
            <label>
              Horário (opcional — vira lembrete)
              <input type="time" value={horario} onChange={(e) => setHorario(e.target.value)} />
            </label>
          </>
        ) : (
          <label>
            Prazo (opcional)
            <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          </label>
        )}

        <button className="btn btn-principal" disabled={!titulo.trim() || ocupado} onClick={salvar}>▶ SALVAR</button>
        {missao && <button className="btn btn-perigo" onClick={apagar}>Apagar missão</button>}
      </div>
    </Modal>
  )
}

const LEMBRETES = [
  [0, 'Na hora'], [5, '5 min antes'], [10, '10 min antes'], [15, '15 min antes'],
  [30, '30 min antes'], [60, '1 hora antes'], [120, '2 horas antes'], [1440, '1 dia antes'],
] as const

export function CompromissoForm({ comp, diaInicial, aoFechar }: { comp: Compromisso | null; diaInicial: string; aoFechar: () => void }) {
  const { salvarCompromisso, apagarCompromisso } = useStore()
  const ini = comp ? new Date(comp.inicio) : null
  const [titulo, setTitulo] = useState(comp?.titulo ?? '')
  const [dia, setDia] = useState(ini ? isoDia(ini) : diaInicial)
  const [hr, setHr] = useState(ini ? hora(ini) : proximaHoraCheia())
  const [dur, setDur] = useState(comp?.duracao_min ?? 60)
  const [lemb, setLemb] = useState(comp?.lembrete_min ?? 15)
  const [local, setLocal] = useState(comp?.local ?? '')
  const [notas, setNotas] = useState(comp?.notas ?? '')
  const [ocupado, setOcupado] = useState(false)

  async function salvar() {
    if (!titulo.trim() || !dia || !hr) return
    setOcupado(true)
    try {
      const [y, m, d] = dia.split('-').map(Number)
      const [hh, mm] = hr.split(':').map(Number)
      await salvarCompromisso({
        id: comp?.id,
        titulo: titulo.trim(),
        inicio: new Date(y, m - 1, d, hh, mm).toISOString(),
        duracao_min: dur,
        lembrete_min: lemb,
        local: local.trim() || null,
        notas: notas.trim() || null,
      })
      aoFechar()
    } finally {
      setOcupado(false)
    }
  }

  async function apagar() {
    if (!comp || !confirm(`Apagar "${comp.titulo}"?`)) return
    await apagarCompromisso(comp.id)
    aoFechar()
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={comp ? 'EDITAR COMPROMISSO' : 'NOVO COMPROMISSO'}>
      <div className="form">
        <label>
          O quê?
          <input autoFocus maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Consulta no dentista" />
        </label>
        <div className="linha">
          <label>Dia<input type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></label>
          <label>Hora<input type="time" value={hr} onChange={(e) => setHr(e.target.value)} /></label>
        </div>
        <div className="linha">
          <label>
            Duração
            <select value={dur} onChange={(e) => setDur(Number(e.target.value))}>
              {[15, 30, 45, 60, 90, 120, 180, 240].map((n) => <option key={n} value={n}>{n < 60 ? `${n} min` : `${n / 60}h`}</option>)}
            </select>
          </label>
          <label>
            Lembrete
            <select value={lemb} onChange={(e) => setLemb(Number(e.target.value))}>
              {LEMBRETES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
        </div>
        <label>Onde? (opcional)<input maxLength={120} value={local} onChange={(e) => setLocal(e.target.value)} /></label>
        <label>Notas (opcional)<textarea rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>
        <button className="btn btn-principal" disabled={!titulo.trim() || ocupado} onClick={salvar}>▶ SALVAR</button>
        {comp && <button className="btn btn-perigo" onClick={apagar}>Apagar compromisso</button>}
      </div>
    </Modal>
  )
}

function proximaHoraCheia(): string {
  const h = (new Date().getHours() + 1) % 24
  return `${String(h).padStart(2, '0')}:00`
}
