import { useState } from 'react'
import { useStore } from '../lib/store'
import type { Remedio } from '../lib/types'
import { isoDia } from '../lib/dates'
import { Barra, Caixa, Check, Modal, Vazio } from '../components/ui'

// ======== Água ========

export function CartaoAgua({ compacto = false }: { compacto?: boolean }) {
  const { heroi, agua, beberAgua, desfazerAgua } = useStore()
  const [config, setConfig] = useState(false)
  const [outro, setOutro] = useState(false)
  if (!heroi) return null
  const hoje = isoDia()
  const copos = agua.filter((a) => a.dia === hoje)
  const total = copos.reduce((s, a) => s + a.ml, 0)
  const meta = heroi.meta_agua_ml
  const nMeta = Math.ceil(meta / 250)
  const nCheios = Math.floor(total / 250)

  return (
    <Caixa titulo="ÁGUA DE HOJE">
      <div className="agua-topo">
        <span className="agua-ml">{(total / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L <small>de {(meta / 1000).toLocaleString('pt-BR')} L</small></span>
        {total >= meta && <span className="agua-extra">{total > meta ? `+${total - meta} ml além da meta 💪` : 'Meta batida! 🏆'}</span>}
      </div>
      <Barra rotulo="H₂O" valor={total} max={meta} tipo="agua" />
      {!compacto && (
        <div className="copos" aria-hidden>
          {Array.from({ length: Math.max(nMeta, nCheios) }, (_, i) => (
            <span key={i} className={`copo ${i < nCheios ? (i >= nMeta ? 'extra' : 'cheio') : ''}`} />
          ))}
        </div>
      )}
      <div className="agua-botoes">
        <button className="btn-agua" onClick={() => beberAgua(250)}>+250 ml</button>
        <button className="btn-agua" onClick={() => beberAgua(500)}>+500 ml</button>
        <button className="btn-agua" onClick={() => setOutro(true)}>Outro…</button>
      </div>
      <div className="linha-acoes">
        {copos.length > 0 ? <button className="btn btn-link" onClick={desfazerAgua}>↶ Desfazer último</button> : <span />}
        {!compacto && <button className="btn btn-link" onClick={() => setConfig(true)}>⚙ Meta e lembretes</button>}
      </div>
      {outro && <OutroValor aoFechar={() => setOutro(false)} />}
      {config && <ConfigAgua aoFechar={() => setConfig(false)} />}
    </Caixa>
  )
}

function OutroValor({ aoFechar }: { aoFechar: () => void }) {
  const { beberAgua } = useStore()
  const [ml, setMl] = useState(300)
  return (
    <Modal aberto aoFechar={aoFechar} titulo="QUANTO VOCÊ BEBEU?">
      <div className="form">
        <label>Mililitros<input type="number" inputMode="numeric" min={1} max={3000} value={ml} onChange={(e) => setMl(Number(e.target.value))} /></label>
        <div className="segmentos">
          {[150, 200, 350, 750, 1000].map((v) => <button key={v} className={ml === v ? 'on' : ''} onClick={() => setMl(v)}>{v}</button>)}
        </div>
        <button className="btn btn-principal" disabled={!(ml >= 1 && ml <= 3000)} onClick={async () => { await beberAgua(ml); aoFechar() }}>▶ REGISTRAR</button>
      </div>
    </Modal>
  )
}

function ConfigAgua({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarConfigAgua } = useStore()
  const [meta, setMeta] = useState(heroi?.meta_agua_ml ?? 2000)
  const [cada, setCada] = useState(heroi?.agua_lembrete_h ?? 0)
  const [ini, setIni] = useState(heroi?.agua_inicio.slice(0, 5) ?? '08:00')
  const [fim, setFim] = useState(heroi?.agua_fim.slice(0, 5) ?? '22:00')
  return (
    <Modal aberto aoFechar={aoFechar} titulo="ÁGUA: META E LEMBRETES">
      <div className="form">
        <label>
          Meta diária
          <select value={meta} onChange={(e) => setMeta(Number(e.target.value))}>
            {[1500, 2000, 2500, 3000, 3500, 4000].map((v) => <option key={v} value={v}>{(v / 1000).toLocaleString('pt-BR')} L</option>)}
          </select>
        </label>
        <small>A contagem volta a zero todo dia. Você pode passar da meta à vontade.</small>
        <label>
          Lembrar de beber
          <select value={cada} onChange={(e) => setCada(Number(e.target.value))}>
            <option value={0}>Não lembrar</option>
            {[1, 2, 3, 4].map((v) => <option key={v} value={v}>A cada {v} hora{v > 1 ? 's' : ''}</option>)}
          </select>
        </label>
        {cada > 0 && (
          <div className="linha">
            <label>Das<input type="time" value={ini} onChange={(e) => setIni(e.target.value)} /></label>
            <label>Até<input type="time" value={fim} onChange={(e) => setFim(e.target.value)} /></label>
          </div>
        )}
        {cada > 0 && <small>Quando você bate a meta, os lembretes do dia param.</small>}
        <button className="btn btn-principal" onClick={async () => { await salvarConfigAgua({ meta_agua_ml: meta, agua_lembrete_h: cada, agua_inicio: ini, agua_fim: fim }); aoFechar() }}>▶ SALVAR</button>
      </div>
    </Modal>
  )
}

// ======== Remédios ========

export function dosesDoDia(remedios: Remedio[], doses: { remedio_id: string; dia: string; horario: string }[], dia: string) {
  const tomadas = new Set(doses.filter((d) => d.dia === dia).map((d) => d.remedio_id + d.horario))
  return remedios
    .flatMap((r) => r.horarios.map((h) => ({ r, h, tomada: tomadas.has(r.id + h) })))
    .sort((a, b) => a.h.localeCompare(b.h))
}

export function RemediosHoje({ titulo = 'REMÉDIOS DE HOJE', semVazio = false }: { titulo?: string; semVazio?: boolean }) {
  const { remedios, doses, alternarDose } = useStore()
  const hoje = isoDia()
  const lista = dosesDoDia(remedios, doses, hoje)
  if (lista.length === 0 && semVazio) return null
  const agoraHM = new Date().toTimeString().slice(0, 5)
  const n = lista.filter((x) => x.tomada).length
  return (
    <Caixa titulo={`${titulo}${lista.length ? ` · ${n}/${lista.length}` : ''}`}>
      {lista.length === 0 ? <Vazio>Nenhum remédio com horário.</Vazio> : (
        <ul className="lista">
          {lista.map(({ r, h, tomada }) => {
            const atrasada = !tomada && h.slice(0, 5) < agoraHM
            return (
              <li key={r.id + h} className={`item ${tomada ? 'feito' : ''}`}>
                <span className="dose-hora">{h.slice(0, 5)}</span>
                <span className={`tag ${r.energia}`}>{r.energia === 'hp' ? '♥' : '✦'}</span>
                <span className="item-titulo">
                  {r.nome}
                  <small> · {r.dose ?? ''}{atrasada ? ' · ⚠ atrasada' : ''}</small>
                </span>
                <Check marcado={tomada} rotulo={`Tomei ${r.nome} das ${h.slice(0, 5)}`} aoClicar={() => alternarDose(r.id, hoje, h)} />
              </li>
            )
          })}
        </ul>
      )}
    </Caixa>
  )
}

function RemedioForm({ remedio, aoFechar }: { remedio: Remedio | null; aoFechar: () => void }) {
  const { salvarRemedio, apagarRemedio } = useStore()
  const [nome, setNome] = useState(remedio?.nome ?? '')
  const [dose, setDose] = useState(remedio?.dose ?? '')
  const [energia, setEnergia] = useState(remedio?.energia ?? 'hp')
  const [horarios, setHorarios] = useState<string[]>(remedio?.horarios.map((h) => h.slice(0, 5)) ?? [])
  const [novoH, setNovoH] = useState('08:00')
  const [controlar, setControlar] = useState(remedio?.estoque != null)
  const [estoque, setEstoque] = useState(remedio?.estoque ?? 30)
  const [alerta, setAlerta] = useState(remedio?.estoque_alerta ?? 5)
  const [ocupado, setOcupado] = useState(false)

  const addHorario = () => novoH && !horarios.includes(novoH) && setHorarios([...horarios, novoH].sort())

  async function salvar() {
    if (!nome.trim()) return
    setOcupado(true)
    try {
      await salvarRemedio({
        id: remedio?.id, nome: nome.trim(), dose: dose.trim() || null, energia,
        horarios, estoque: controlar ? estoque : null, estoque_alerta: alerta,
      })
      aoFechar()
    } finally { setOcupado(false) }
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={remedio ? 'EDITAR REMÉDIO' : 'NOVO REMÉDIO'}>
      <div className="form">
        <label>Nome<input autoFocus maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Ritalina" /></label>
        <label>Dose<input maxLength={60} value={dose} onChange={(e) => setDose(e.target.value)} placeholder="Ex.: 1 comprimido de 10 mg" /></label>
        <div className="campo">
          <span>É para…</span>
          <div className="segmentos">
            <button className={energia === 'hp' ? 'on hp' : ''} onClick={() => setEnergia('hp')}>♥ Corpo · HP</button>
            <button className={energia === 'mp' ? 'on mp' : ''} onClick={() => setEnergia('mp')}>✦ Mente · MP</button>
          </div>
          <small>Cada dose tomada: +10 XP e +10 de {energia === 'hp' ? 'HP' : 'MP'}.</small>
        </div>
        <div className="campo">
          <span>Horários (todo dia)</span>
          <div className="horarios">
            {horarios.map((h) => (
              <span key={h} className="horario-chip">{h}<button onClick={() => setHorarios(horarios.filter((x) => x !== h))} aria-label={`Tirar ${h}`}>✕</button></span>
            ))}
          </div>
          <div className="linha">
            <input type="time" value={novoH} onChange={(e) => setNovoH(e.target.value)} />
            <button className="btn" style={{ padding: 10 }} onClick={addHorario}>+ Horário</button>
          </div>
          {horarios.length === 0 && <small>Sem horário: não lembra e não aparece no dia.</small>}
        </div>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" style={{ width: 22, height: 22 }} checked={controlar} onChange={(e) => setControlar(e.target.checked)} />
          Controlar estoque
        </label>
        {controlar && (
          <div className="linha">
            <label>Tenho agora<input type="number" inputMode="numeric" min={0} value={estoque} onChange={(e) => setEstoque(Math.max(0, Number(e.target.value)))} /></label>
            <label>Avisar com<input type="number" inputMode="numeric" min={0} value={alerta} onChange={(e) => setAlerta(Math.max(0, Number(e.target.value)))} /></label>
          </div>
        )}
        <button className="btn btn-principal" disabled={!nome.trim() || ocupado} onClick={salvar}>▶ SALVAR</button>
        {remedio && (
          <button className="btn btn-perigo" onClick={async () => { if (confirm(`Remover ${remedio.nome}? O histórico de doses continua contando.`)) { await apagarRemedio(remedio.id); aoFechar() } }}>
            Remover remédio
          </button>
        )}
      </div>
    </Modal>
  )
}

export function Alquimia() {
  const { remedios } = useStore()
  const [editando, setEditando] = useState<Remedio | null | 'novo'>(null)

  return (
    <div className="tela">
      <header className="topo">
        <h1>SAUDE</h1>
        <p className="sub">Água e remédios. Cuidar do corpo também é missão.</p>
      </header>

      <CartaoAgua />
      <RemediosHoje />

      <Caixa titulo="MEUS REMÉDIOS">
        {remedios.length === 0 ? <Vazio>Nenhum remédio cadastrado. Toque em <b>+</b>.</Vazio> : (
          <ul className="lista">
            {remedios.map((r) => {
              const baixo = r.estoque !== null && r.estoque <= r.estoque_alerta
              return (
                <li key={r.id} className="item">
                  <span className={`tag ${r.energia}`}>{r.energia === 'hp' ? '♥' : '✦'}</span>
                  <button className="item-corpo" onClick={() => setEditando(r)}>
                    <span className="item-titulo">{r.nome}</span>
                    <small>
                      {r.horarios.length ? r.horarios.map((h) => h.slice(0, 5)).join(', ') : 'sem horário'}
                      {r.estoque !== null && <> · <span className={baixo ? 'alerta-estoque' : ''}>{baixo ? '⚠ ' : ''}estoque: {r.estoque}</span></>}
                    </small>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Caixa>

      <button className="fab" onClick={() => setEditando('novo')} aria-label="Novo remédio">+</button>
      {editando && <RemedioForm remedio={editando === 'novo' ? null : editando} aoFechar={() => setEditando(null)} />}
    </div>
  )
}
