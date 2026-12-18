import { useState } from 'react'
import { useStore } from '../lib/store'
import { cfg } from '../lib/game'
import { isoDia, somaDias } from '../lib/dates'
import { QUALIDADES, DIVIDA_POR_NOITE, type Qualidade } from '../lib/sono'
import { Modal } from './ui'

const CHAVE_PULOU = 'checkin-sono-pulado'

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

/** O check-in de hoje ainda falta? (motor v6 ligado, sem noite com qualidade, não pulado hoje, depois das 4h) */
export function faltaCheckin(registros: { dia: string; tipo: string; qualidade?: number | null }[], agora = new Date()) {
  const hoje = isoDia(agora)
  if (agora.getHours() < 4) return false
  if (localStorage.getItem(CHAVE_PULOU) === hoje) return false
  return !registros.some((r) => r.dia === hoje && r.tipo === 'sono' && r.qualidade != null)
}

/** v6: primeira coisa do dia. Barra do sono (5 pontos), horários e como acordou. */
export function CheckinSono({ divida, aoFechar }: { divida: number; aoFechar: () => void }) {
  const { heroi, registros, registrarNoite, saude } = useStore()
  const c = cfg(heroi?.config)
  const hoje = isoDia()
  // Se já marcou "vou dormir / acordei", aproveita os horários.
  const reg = registros.find((r) => r.dia === hoje && r.tipo === 'sono')
  // v6 etapa 6: senão, os horários do relógio (Health Connect). A sensação continua sendo da pessoa.
  const hc = heroi?.config?.saude?.ligado ? saude.find((s) => s.dia === hoje && s.sono_inicio && s.sono_fim) : undefined
  const doRelogio = !reg?.inicio && !!hc
  const [q, setQ] = useState<Qualidade>(2)
  const [ini, setIni] = useState(reg?.inicio ? hhmm(new Date(reg.inicio)) : hc ? hhmm(new Date(hc.sono_inicio!)) : c.dormir)
  const [fim, setFim] = useState(reg?.fim ? hhmm(new Date(reg.fim)) : hc ? hhmm(new Date(hc.sono_fim!)) : hhmm(new Date()))
  const [corpo, setCorpo] = useState(false)
  const [cabeca, setCabeca] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const atual = QUALIDADES[q]

  const salvar = async () => {
    const [fh, fm] = fim.split(':').map(Number)
    const [ih, im] = ini.split(':').map(Number)
    const base = new Date()
    const f = new Date(base.getFullYear(), base.getMonth(), base.getDate(), fh, fm)
    let i = new Date(base.getFullYear(), base.getMonth(), base.getDate(), ih, im)
    if (i >= f) i = somaDias(i, -1)
    setOcupado(true)
    try {
      await registrarNoite(i, f, q, corpo, cabeca)
      aoFechar()
    } finally {
      setOcupado(false)
    }
  }
  const depois = () => { localStorage.setItem(CHAVE_PULOU, hoje); aoFechar() }

  const comeca = atual.energia - divida * DIVIDA_POR_NOITE
  const hp = Math.max(30, comeca - (corpo ? 15 : 0))
  const mp = Math.max(30, comeca - (cabeca ? 15 : 0))

  return (
    <Modal aberto aoFechar={depois} titulo="BOM DIA! COMO VOCÊ DORMIU?">
      <div className="form checkin-sono">
        <div className="sono-barra">
          <span aria-hidden>😫</span>
          <input type="range" min={0} max={4} step={1} value={q} onChange={(e) => setQ(Number(e.target.value) as Qualidade)}
            aria-label="Como você dormiu" aria-valuetext={atual.nome} />
          <span aria-hidden>😄</span>
        </div>
        <p className="sono-escolha"><span>{atual.emoji}</span> {atual.nome}</p>
        <small className="dica">Não é quanto dormiu, é se descansou.</small>

        <div className="linha">
          <label>Dormi às<input type="time" value={ini} onChange={(e) => setIni(e.target.value)} /></label>
          <label>Acordei às<input type="time" value={fim} onChange={(e) => setFim(e.target.value)} /></label>
        </div>
        {doRelogio && <small className="dica">⌚ Horários do Health Connect ({Math.floor(hc!.sono_min! / 60)} h {hc!.sono_min! % 60} min). Dá para corrigir.</small>}

        <label className="linha-check"><input type="checkbox" checked={corpo} onChange={(e) => setCorpo(e.target.checked)} /> Acordei com o corpo cansado</label>
        <label className="linha-check"><input type="checkbox" checked={cabeca} onChange={(e) => setCabeca(e.target.checked)} /> Acordei com a cabeça cansada</label>

        <p className="msg">
          Você começa o dia com <b>{hp} HP</b> e <b>{mp} MP</b>
          {divida > 0 ? <> (já descontada a dívida de sono: {divida} {divida === 1 ? 'noite' : 'noites'}, −{divida * DIVIDA_POR_NOITE})</> : null}.
        </p>

        <button className="btn btn-principal" disabled={ocupado} onClick={salvar}>☀ COMEÇAR O DIA</button>
        <button className="btn btn-link" onClick={depois}>Depois</button>
      </div>
    </Modal>
  )
}
