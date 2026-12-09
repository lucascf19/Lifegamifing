import { useState } from 'react'
import { useStore } from '../lib/store'
import type { Remedio } from '../lib/types'
import { isoDia, somaDias } from '../lib/dates'
import { cfg } from '../lib/game'
import { Barra, Caixa, Check, Modal, Vazio } from '../components/ui'

// ======== Água ========

export function CartaoAgua({ compacto = false }: { compacto?: boolean }) {
  const { heroi, agua, beberAgua, desfazerAgua } = useStore()
  const [outro, setOutro] = useState(false)
  if (!heroi) return null
  const hoje = isoDia()
  const copos = agua.filter((a) => a.dia === hoje)
  const total = copos.reduce((s, a) => s + a.ml, 0)
  const meta = heroi.meta_agua_ml
  const copo = cfg(heroi.config).copo_ml
  const nMeta = Math.ceil(meta / copo)
  const nCheios = Math.floor(total / copo)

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
        <button className="btn-agua" onClick={() => beberAgua(copo)}>+{copo} ml</button>
        <button className="btn-agua" onClick={() => beberAgua(copo * 2)}>+{copo * 2} ml</button>
        <button className="btn-agua" onClick={() => setOutro(true)}>Outro…</button>
      </div>
      <div className="linha-acoes">
        {copos.length > 0 ? <button className="btn btn-link" onClick={desfazerAgua}>↶ Desfazer último</button> : <span />}
        {!compacto && <small className="sub-claro">Copo e meta: Herói › Ajustes</small>}
      </div>
      {outro && <OutroValor aoFechar={() => setOutro(false)} />}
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

export function ConfigAgua({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarConfigAgua } = useStore()
  const [meta, setMeta] = useState(heroi?.meta_agua_ml ?? 2000)
  const [cada, setCada] = useState(heroi?.agua_lembrete_h ?? 0)
  const [ini, setIni] = useState(heroi?.agua_inicio.slice(0, 5) ?? '08:00')
  const [fim, setFim] = useState(heroi?.agua_fim.slice(0, 5) ?? '22:00')
  const [copo, setCopo] = useState(cfg(heroi?.config).copo_ml)
  return (
    <Modal aberto aoFechar={aoFechar} titulo="ÁGUA: COPO, META E LEMBRETES">
      <div className="form">
        <div className="campo">
          <span>Copo padrão (botão rápido da tela inicial)</span>
          <div className="pilulas">
            {[150, 200, 250, 300, 350, 500].map((v) => <button key={v} type="button" className={`pilula ${copo === v ? 'on' : ''}`} onClick={() => setCopo(v)}>{v} ml</button>)}
          </div>
          <label className="linha-inline">Outro valor<input type="number" inputMode="numeric" min={50} max={2000} step={10} value={copo} onChange={(e) => setCopo(Number(e.target.value))} /> ml</label>
        </div>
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
        <button className="btn btn-principal" disabled={!(copo >= 50 && copo <= 2000)} onClick={async () => { await salvarConfigAgua({ meta_agua_ml: meta, agua_lembrete_h: cada, agua_inicio: ini, agua_fim: fim }, Math.round(copo)); aoFechar() }}>▶ SALVAR</button>
      </div>
    </Modal>
  )
}

// ======== Remédios ========

export function dosesDoDia(remedios: Remedio[], doses: { remedio_id: string; dia: string; horario: string; pulada?: boolean }[], dia: string) {
  const doDia = doses.filter((d) => d.dia === dia)
  const tomadas = new Set(doDia.filter((d) => !d.pulada).map((d) => d.remedio_id + d.horario))
  const puladas = new Set(doDia.filter((d) => d.pulada).map((d) => d.remedio_id + d.horario))
  return remedios
    .flatMap((r) => r.horarios.map((h) => ({ r, h, tomada: tomadas.has(r.id + h), pulada: puladas.has(r.id + h) })))
    .sort((a, b) => a.h.localeCompare(b.h))
}

export function RemediosHoje({ titulo = 'REMÉDIOS DE HOJE', semVazio = false }: { titulo?: string; semVazio?: boolean }) {
  const { remedios, doses, alternarDose, pularDose } = useStore()
  const hoje = isoDia()
  const lista = dosesDoDia(remedios, doses, hoje)
  if (lista.length === 0 && semVazio) return null
  const agoraHM = new Date().toTimeString().slice(0, 5)
  const n = lista.filter((x) => x.tomada || x.pulada).length
  return (
    <Caixa titulo={`${titulo}${lista.length ? ` · ${n}/${lista.length}` : ''}`}>
      {lista.length === 0 ? <Vazio>Nenhum remédio com horário.</Vazio> : (
        <ul className="lista">
          {lista.map(({ r, h, tomada, pulada }) => {
            const atrasada = !tomada && !pulada && h.slice(0, 5) < agoraHM
            return (
              <li key={r.id + h} className={`item ${tomada || pulada ? 'feito' : ''}`}>
                <span className="dose-hora">{h.slice(0, 5)}</span>
                <span className={`tag ${r.energia}`}>{r.energia === 'hp' ? '♥' : '✦'}</span>
                <span className="item-titulo">
                  {r.nome}
                  <small> · {r.dose ?? ''}{atrasada ? ' · ⚠ atrasada' : ''}{pulada ? ' · não vou tomar hoje' : ''}</small>
                </span>
                {!tomada && !pulada && <button className="btn-pular" onClick={() => pularDose(r.id, hoje, h)} aria-label={`Não vou tomar ${r.nome} hoje`}>pular</button>}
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
  const [alerta, setAlerta] = useState(remedio?.estoque_alerta ?? 10)
  const [porCaixa, setPorCaixa] = useState(remedio?.unidades_caixa ?? 30)
  const [ocupado, setOcupado] = useState(false)

  const addHorario = () => novoH && !horarios.includes(novoH) && setHorarios([...horarios, novoH].sort())

  async function salvar() {
    if (!nome.trim() || horarios.length === 0) return
    setOcupado(true)
    try {
      await salvarRemedio({
        id: remedio?.id, nome: nome.trim(), dose: dose.trim() || null, energia,
        horarios, estoque: controlar ? estoque : null, estoque_alerta: alerta,
        unidades_caixa: controlar ? porCaixa : null,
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
          <span>Horários * (todo dia · aparecem no calendário e avisam no celular)</span>
          <div className="horarios">
            {horarios.map((h) => (
              <span key={h} className="horario-chip">{h}<button onClick={() => setHorarios(horarios.filter((x) => x !== h))} aria-label={`Tirar ${h}`}>✕</button></span>
            ))}
          </div>
          <div className="linha">
            <input type="time" value={novoH} onChange={(e) => setNovoH(e.target.value)} />
            <button className="btn" style={{ padding: 10 }} onClick={addHorario}>+ Horário</button>
          </div>
          {horarios.length === 0 && <small className="aviso-obrigatorio">⚠ Escolha a hora e toque em “+ Horário”. Todo remédio precisa de pelo menos um horário.</small>}
        </div>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" style={{ width: 22, height: 22 }} checked={controlar} onChange={(e) => setControlar(e.target.checked)} />
          Controlar estoque
        </label>
        {controlar && (
          <>
            <div className="linha">
              <label>Comprimidos por caixa<input type="number" inputMode="numeric" min={1} max={1000} value={porCaixa} onChange={(e) => setPorCaixa(Math.max(1, Number(e.target.value)))} /></label>
              <label>Tenho agora (unid.)<input type="number" inputMode="numeric" min={0} value={estoque} onChange={(e) => setEstoque(Math.max(0, Number(e.target.value)))} /></label>
            </div>
            <small>= {textoCaixas(estoque, porCaixa)}. Para somar uma compra, use “📦 Repor” no cartão.</small>
            <label>Avisar quando tiver menos de<input type="number" inputMode="numeric" min={0} value={alerta} onChange={(e) => setAlerta(Math.max(0, Number(e.target.value)))} /></label>
          </>
        )}
        <button className="btn btn-principal" disabled={!nome.trim() || horarios.length === 0 || ocupado} onClick={salvar}>▶ SALVAR</button>
        {remedio && (
          <button className="btn btn-perigo" onClick={async () => { if (confirm(`Remover ${remedio.nome}? O histórico de doses continua contando.`)) { await apagarRemedio(remedio.id); aoFechar() } }}>
            Remover remédio
          </button>
        )}
      </div>
    </Modal>
  )
}

export function GerenciarRemedios({ titulo = 'MEUS REMÉDIOS' }: { titulo?: string }) {
  const { remedios, tarefas } = useStore()
  const [editando, setEditando] = useState<Remedio | null | 'novo'>(null)
  const [repor, setRepor] = useState<Remedio | null>(null)
  const [comprar, setComprar] = useState<Remedio | null>(null)

  return (
    <Caixa titulo={titulo}>
      {remedios.length === 0 ? <Vazio>Nenhum remédio cadastrado.</Vazio> : (
        <div className="remedios">
          {remedios.map((r) => {
            const controla = r.estoque !== null
            const caixa = Math.max(1, r.unidades_caixa ?? r.estoque_cheio ?? 30)
            const est = r.estoque ?? 0
            // Caixas fechadas além da que está em uso + barra da caixa em uso
            const extras = est > caixa ? Math.ceil(est / caixa) - 1 : 0
            const naCaixa = est - extras * caixa
            const baixo = controla && est < r.estoque_alerta
            const porDia = Math.max(1, r.horarios.length)
            const dias = controla ? Math.floor(r.estoque! / porDia) : 0
            const compra = r.tarefa_compra ? tarefas.find((t) => t.id === r.tarefa_compra && !t.concluida_em) : undefined
            return (
              <div key={r.id} className={`remedio-card ${baixo ? 'baixo' : ''}`}>
                <button className="remedio-topo" onClick={() => setEditando(r)}>
                  <span className={`tag ${r.energia}`}>💊</span>
                  <span className="remedio-nome">
                    <strong>{r.nome}</strong>
                    {r.dose && <small>{r.dose}</small>}
                  </span>
                  <span className="remedio-editar">✎</span>
                </button>
                <div className="horarios">
                  {r.horarios.length ? r.horarios.map((h) => <span key={h} className="horario-chip">⏰ {h.slice(0, 5)}</span>) : <small className="aviso-obrigatorio">⚠ sem horário: toque no ✎ e defina</small>}
                </div>
                {controla ? (
                  <>
                    <div className={`estoque ${baixo ? 'baixo' : est < caixa / 2 ? 'meio' : ''}`}>
                      <div className="estoque-trilho" role="progressbar" aria-valuenow={naCaixa} aria-valuemax={caixa} aria-label={`Caixa em uso de ${r.nome}`}>
                        <div className="estoque-cheio" style={{ width: `${Math.min(100, (naCaixa / caixa) * 100)}%` }} />
                      </div>
                      <span className="estoque-num"><b>{naCaixa}</b>/{caixa}</span>
                      {extras > 0 && <span className="caixas-extra" title={`${extras} caixa(s) fechada(s)`}>📦×{extras}</span>}
                    </div>
                    <small className={baixo ? 'alerta-estoque' : 'sub-claro'}>
                      {baixo ? '⚠ Estoque baixo · ' : ''}{est} comprimidos ({textoCaixas(est, caixa)}){r.horarios.length ? ` · dá para ~${dias} dia${dias === 1 ? '' : 's'}` : ''}
                    </small>
                    <div className="remedio-acoes">
                      {compra ? (
                        <button className="chip-compra" onClick={() => setComprar(r)}>🛒 Compra marcada{compra.data_limite ? ` p/ ${compra.data_limite.slice(8, 10)}/${compra.data_limite.slice(5, 7)}` : ''} ✎</button>
                      ) : (
                        <button className={`btn btn-compra ${baixo ? '' : 'desligado'}`} disabled={!baixo} onClick={() => setComprar(r)}
                          title={baixo ? '' : `Habilita quando tiver menos de ${r.estoque_alerta}`}>
                          🛒 Definir compra
                        </button>
                      )}
                      <button className="btn" onClick={() => setRepor(r)}>📦 Repor</button>
                    </div>
                    {!baixo && !compra && <small className="sub-claro">“Definir compra” libera com menos de {r.estoque_alerta} unidades.</small>}
                  </>
                ) : (
                  <button className="btn btn-link" onClick={() => setEditando(r)}>+ Controlar estoque</button>
                )}
              </div>
            )
          })}
        </div>
      )}
      <button className="btn" onClick={() => setEditando('novo')}>+ Cadastrar remédio</button>
      {editando && <RemedioForm remedio={editando === 'novo' ? null : editando} aoFechar={() => setEditando(null)} />}
      {repor && <ReporEstoque remedio={repor} aoFechar={() => setRepor(null)} />}
      {comprar && <DefinirCompra remedio={comprar} aoFechar={() => setComprar(null)} />}
    </Caixa>
  )
}

export function textoCaixas(unid: number, porCaixa: number) {
  const c = Math.floor(unid / porCaixa), resto = unid % porCaixa
  if (!c) return `${unid} avulso${unid === 1 ? '' : 's'}`
  return `${c} caixa${c > 1 ? 's' : ''}${resto ? ` + ${resto}` : ''}`
}

function ReporEstoque({ remedio, aoFechar }: { remedio: Remedio; aoFechar: () => void }) {
  const { reporEstoque, salvarRemedio } = useStore()
  const [porCaixa, setPorCaixa] = useState(remedio.unidades_caixa ?? 30)
  const [caixas, setCaixas] = useState(1)
  const [avulsos, setAvulsos] = useState(0)
  const total = caixas * porCaixa + avulsos
  return (
    <Modal aberto aoFechar={aoFechar} titulo="REPOR ESTOQUE">
      <div className="form">
        <p className="sub-claro">O que você comprou de <b>{remedio.nome}</b>? Soma aos {remedio.estoque ?? 0} que já tem.</p>
        <div className="campo">
          <span>Quantas caixas?</span>
          <div className="contador">
            <button type="button" onClick={() => setCaixas(Math.max(0, caixas - 1))} aria-label="Menos uma caixa">−</button>
            <strong>{caixas}</strong>
            <button type="button" onClick={() => setCaixas(caixas + 1)} aria-label="Mais uma caixa">+</button>
          </div>
        </div>
        <div className="linha">
          <label>Comprimidos por caixa<input type="number" inputMode="numeric" min={1} max={1000} value={porCaixa} onChange={(e) => setPorCaixa(Math.max(1, Number(e.target.value)))} /></label>
          <label>Avulsos (opcional)<input type="number" inputMode="numeric" min={0} value={avulsos} onChange={(e) => setAvulsos(Math.max(0, Number(e.target.value)))} /></label>
        </div>
        <p className="total-repor">+{total} comprimidos → fica com <b>{(remedio.estoque ?? 0) + total}</b></p>
        {remedio.tarefa_compra && <small>A tarefa “Comprar {remedio.nome}” será concluída (com XP).</small>}
        <button className="btn btn-principal" disabled={!(total >= 1 && total <= 10000)} onClick={async () => {
          if (porCaixa !== remedio.unidades_caixa) await salvarRemedio({ id: remedio.id, nome: remedio.nome, unidades_caixa: porCaixa })
          await reporEstoque(remedio.id, total); aoFechar()
        }}>▶ REPOR</button>
      </div>
    </Modal>
  )
}

function DefinirCompra({ remedio, aoFechar }: { remedio: Remedio; aoFechar: () => void }) {
  const { definirCompra, tarefas } = useStore()
  const porDia = Math.max(1, remedio.horarios.length)
  const dias = Math.floor((remedio.estoque ?? 0) / porDia)
  const acaba = isoDia(somaDias(new Date(), dias))
  const sugerida = isoDia(somaDias(new Date(), Math.max(0, dias - 2)))
  const atual = remedio.tarefa_compra ? tarefas.find((t) => t.id === remedio.tarefa_compra && !t.concluida_em)?.data_limite : null
  const [data, setData] = useState(atual ?? sugerida)
  const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
  return (
    <Modal aberto aoFechar={aoFechar} titulo="QUANDO VOU COMPRAR?">
      <div className="form">
        <p className="sub-claro">Restam <b>{remedio.estoque}</b> de {remedio.nome}: acaba por volta de <b>{br(acaba)}</b> (~{dias} dia{dias === 1 ? '' : 's'}).</p>
        <div className="pilulas">
          {[['Hoje', 0], ['Amanhã', 1], ['Em 2 dias', 2], ['Em 3 dias', 3]].map(([n, k]) => {
            const iso = isoDia(somaDias(new Date(), k as number))
            return <button key={n} type="button" className={`pilula ${data === iso ? 'on' : ''}`} onClick={() => setData(iso)}>{n}</button>
          })}
        </div>
        <label>Ou escolha o dia<input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        {data > acaba && <small className="alerta-estoque">⚠ Essa data é depois de o remédio acabar.</small>}
        <small>Vira a tarefa “Comprar {remedio.nome}” (alta prioridade) e aparece no calendário nesse dia.</small>
        <button className="btn btn-principal" disabled={!data} onClick={async () => { await definirCompra(remedio.id, data); aoFechar() }}>🛒 {atual ? 'MUDAR DATA' : 'MARCAR COMPRA'}</button>
      </div>
    </Modal>
  )
}
