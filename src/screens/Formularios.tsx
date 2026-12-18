import { useState } from 'react'
import { useStore } from '../lib/store'
import type { Alvo, Compromisso, Missao, Peso, Repete, TipoMissao } from '../lib/types'
import { DIAS_CURTOS, deIsoDia, isoDia, hora, somaDias } from '../lib/dates'
import { conflitosEm } from '../lib/agenda'
import { ocorreEm } from '../lib/repete'
import { SeletorAlvo, SeletorDuracao, SeletorGasto, SeletorPeso, SeletorRepete, SeletorTipo, useTipo } from '../components/Campos'
import { perfilDe, toleranciaPadrao } from '../lib/classes'
import { motorLigado } from '../lib/motorApp'
import { DIFICULDADE_NOME, XP_POR_DIFICULDADE } from '../lib/game'
import { Modal } from '../components/ui'

export function MissaoForm({ missao, tipoInicial, aoFechar }: { missao: Missao | null; tipoInicial: TipoMissao; aoFechar: () => void }) {
  const { salvarMissao, apagarMissao, heroi, salvarConfig } = useStore()
  const v5 = motorLigado(heroi?.config)
  const [titulo, setTitulo] = useState(missao?.titulo ?? '')
  const tipo: TipoMissao = missao?.tipo ?? tipoInicial
  const [energia, setEnergia] = useState<Alvo>(missao?.energia ?? (v5 ? 'mp' : 'hp'))
  const [dif, setDif] = useState<1 | 2 | 3>(missao?.dificuldade ?? 1)
  const [peso, setPeso] = useState<Peso>(missao?.peso ?? 2)
  const [gasto, setGasto] = useState<number>(missao?.gasto ?? 0)
  const [tol, setTol] = useState(missao?.tolerancia_min ?? toleranciaPadrao(perfilDe(heroi?.config)))
  // v6 etapas 3 e 5: tipo pelo título, gasta ou recupera, gasto sugerido pela classe.
  const tp = useTipo({ titulo, inicial: missao?.categoria, recuperaInicial: missao?.recupera, config: heroi?.config,
    alvo: energia, setAlvo: setEnergia, editando: !!missao, gasto, setGasto })
  const recupera = tp.recupera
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
        // v5 grava peso/tolerância; `dificuldade` segue para o cálculo antigo enquanto ele existir.
        ...(v5 ? { peso, gasto, categoria: tp.tipo, recupera: tp.recuperaGravar, tolerancia_min: tol, dificuldade: Math.min(peso, 3) as 1 | 2 | 3 } : { dificuldade: dif }),
        dias: tipo === 'rotina' ? dias : [],
        horario: tipo === 'rotina' && horario ? horario : null,
        prazo: tipo === 'jornada' && prazo ? prazo : null,
      })
      const aprendidas = v5 ? tp.aprender() : null
      if (aprendidas && heroi) await salvarConfig({ ...heroi.config, tipo_palavras: aprendidas }, true)
      aoFechar()
    } finally {
      setOcupado(false)
    }
  }

  async function apagar() {
    if (!missao || !confirm(`Apagar o hábito "${missao.titulo}"? O XP já ganho com ele também sai.`)) return
    await apagarMissao(missao.id)
    aoFechar()
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={missao ? 'EDITAR HÁBITO' : 'NOVO HÁBITO'}>
      <div className="form">
        <label>
          O que fazer?
          <input autoFocus maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Ler 10 páginas" />
        </label>

        {v5 ? (
          <>
            <SeletorTipo tipo={tp.tipo} auto={tp.auto} aoMudar={tp.escolher} />
            <SeletorAlvo alvo={energia} aoMudar={tp.mudarAlvo} recupera={recupera} />
            <SeletorGasto gasto={gasto} alvo={energia} aoMudar={tp.mudarGasto} recupera={recupera} aoRecuperar={tp.mudarRecupera} sugerido={tp.sugerido} />
            <SeletorPeso peso={peso} tolerancia={tol} temHorario={tipo === 'rotina' && !!horario} aoMudar={(p, t) => { setPeso(p); setTol(t) }} />
          </>
        ) : (<>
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
        </>)}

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
        {missao && <button className="btn btn-perigo" onClick={apagar}>Apagar hábito</button>}
      </div>
    </Modal>
  )
}

const LEMBRETES = [
  [0, 'Na hora'], [5, '5 min antes'], [10, '10 min antes'], [15, '15 min antes'],
  [30, '30 min antes'], [60, '1 hora antes'], [120, '2 horas antes'], [1440, '1 dia antes'],
] as const

export function CompromissoForm({ comp, diaInicial, aoFechar }: { comp: Compromisso | null; diaInicial: string; aoFechar: () => void }) {
  const store = useStore()
  const { salvarCompromisso, apagarCompromisso, transferirEvento, avisar, parceria, userId } = store
  const casal = parceria?.status === 'aceita' ? parceria : null
  const doParceiro = !!comp && comp.user_id !== userId
  const ini = comp ? new Date(comp.inicio) : null
  const [titulo, setTitulo] = useState(comp?.titulo ?? '')
  const [dia, setDia] = useState(ini ? isoDia(ini) : diaInicial)
  const [hr, setHr] = useState(ini ? hora(ini) : proximaHoraCheia())
  const [dur, setDur] = useState(comp?.duracao_min ?? 60)
  const [lemb, setLemb] = useState(comp?.lembrete_min ?? 15)
  const [repete, setRepete] = useState<Repete>(comp?.repete ?? null)
  const [diasR, setDiasR] = useState<number[]>(comp?.repete_dias ?? [])
  const [local, setLocal] = useState(comp?.local ?? '')
  const [notas, setNotas] = useState(comp?.notas ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [doOutro, setDoOutro] = useState(false)
  const rpg = motorLigado(store.heroi?.config)
  const [energiaEv, setEnergiaEv] = useState<Alvo>(comp?.energia ?? 'mp')
  const [gastoEv, setGastoEv] = useState<number>(comp?.gasto ?? 0)
  const [recuperaEv, setRecuperaEv] = useState<boolean>(!!comp?.recupera)

  async function salvar() {
    if (!titulo.trim() || !dia || !hr) return
    setOcupado(true)
    try {
      const [y, m, d] = dia.split('-').map(Number)
      const [hh, mm] = hr.split(':').map(Number)
      const repDias = repete === 'dias' ? diasR : []
      await salvarCompromisso({
        id: comp?.id,
        titulo: titulo.trim(),
        inicio: new Date(y, m - 1, d, hh, mm).toISOString(),
        duracao_min: dur,
        lembrete_min: lemb,
        local: local.trim() || null,
        notas: notas.trim() || null,
        repete,
        repete_dias: repDias,
        // Modo RPG: o que cansa e quanto vale para quem é dono do evento.
        ...(rpg && !doParceiro && !doOutro ? { energia: energiaEv, gasto: gastoEv, recupera: recuperaEv } : {}),
      }, !comp && !!casal && doOutro)
      // Aviso de conflito (não impede): olha a data e, se repete, as próximas 8 semanas
      const conflitos: string[] = []
      for (let k = 0; k < (repete ? 60 : 1) && conflitos.length < 3; k++) {
        const iso = isoDia(somaDias(new Date(y, m - 1, d), k))
        if (!ocorreEm(repete, repDias, dia, iso)) continue
        const b = deIsoDia(iso)
        const ini = new Date(b.getFullYear(), b.getMonth(), b.getDate(), hh, mm)
        for (const c of conflitosEm(iso, ini, new Date(ini.getTime() + dur * 60_000), comp?.id, store))
          conflitos.push(`${c.titulo} (${iso.slice(8, 10)}/${iso.slice(5, 7)} ${hora(c.inicio)}–${hora(c.fim)})`)
      }
      if (conflitos.length && !doParceiro && !doOutro) avisar(`⚠ Horário cruza com: ${conflitos.slice(0, 3).join(', ')}. Salvei mesmo assim.`, 6000)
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
    <Modal aberto aoFechar={aoFechar} titulo={doParceiro ? `EVENTO DE ${casal?.outro_nome.toUpperCase() ?? 'PARCEIRO'}` : comp ? 'EDITAR EVENTO' : 'NOVO EVENTO'}>
      <div className="form">
        {casal && (
          <small className="aviso-casal">👥 {doParceiro
            ? `Evento de ${casal.outro_nome}. Você pode ajustar; só ${casal.outro_nome} pode apagar.`
            : `${casal.outro_nome} também vê e pode ajustar este evento.`}</small>
        )}
        <label>
          O quê?
          <input autoFocus maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Consulta no dentista" />
        </label>
        <div className="linha">
          <label>Dia<input type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></label>
          <label>Hora<input type="time" value={hr} onChange={(e) => setHr(e.target.value)} /></label>
        </div>
        <SeletorDuracao minutos={dur} aoMudar={setDur} horaInicio={hr} />
        <SeletorRepete repete={repete} dias={diasR} aoMudar={(r, x) => { setRepete(r); setDiasR(x) }} />
        <label>
          Lembrete
          <select value={lemb} onChange={(e) => setLemb(Number(e.target.value))}>
            {LEMBRETES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        {rpg && !doParceiro && !doOutro && (
          <>
            <SeletorAlvo alvo={energiaEv} aoMudar={setEnergiaEv} recupera={recuperaEv} />
            <SeletorGasto gasto={gastoEv} alvo={energiaEv} aoMudar={setGastoEv} recupera={recuperaEv} aoRecuperar={setRecuperaEv} />
          </>
        )}
        <label>Onde? (opcional)<input maxLength={120} value={local} onChange={(e) => setLocal(e.target.value)} /></label>
        <label>Notas (opcional)<textarea rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>
        {casal && !comp && (
          <div className="campo">
            <span>É de quem?</span>
            <div className="segmentos">
              <button type="button" className={!doOutro ? 'on' : ''} onClick={() => setDoOutro(false)}>Meu</button>
              <button type="button" className={doOutro ? 'on' : ''} onClick={() => setDoOutro(true)}>👤 {casal.outro_nome}</button>
            </div>
            {doOutro && <small>Fica na agenda de {casal.outro_nome}, com o lembrete e o XP para {casal.outro_nome}.</small>}
          </div>
        )}
        <button className="btn btn-principal" disabled={!titulo.trim() || ocupado} onClick={salvar}>▶ SALVAR</button>
        {comp && casal && (
          <button className="btn" disabled={ocupado} onClick={async () => {
            const msg = doParceiro ? `Passar "${comp.titulo}" para o seu nome? Ele vira seu (lembrete e XP).` : `Passar "${comp.titulo}" para ${casal.outro_nome}?`
            if (!confirm(msg)) return
            await transferirEvento(comp.id); aoFechar()
          }}>↔ {doParceiro ? 'Passar para meu nome' : `Passar para ${casal.outro_nome}`}</button>
        )}
        {comp && !doParceiro && <button className="btn btn-perigo" onClick={apagar}>Apagar evento</button>}
      </div>
    </Modal>
  )
}

function proximaHoraCheia(): string {
  const h = (new Date().getHours() + 1) % 24
  return `${String(h).padStart(2, '0')}:00`
}
