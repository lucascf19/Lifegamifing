import { useEffect, useState } from 'react'
import { aoReceberAcao } from '../lib/ponte'
import { useStore } from '../lib/store'
import { cfg, ligada, HIGIENE, META_CASA, META_MOVIMENTO, POMODORO, REFEICOES, ROTINAS } from '../lib/game'
import { hora, isoDia, somaDias } from '../lib/dates'
import type { RotinaFixa } from '../lib/types'
import { Barra, Check, Modal, Vazio } from '../components/ui'
import { useTimer, mmss } from '../components/Timer'
import { CartaoAgua, GerenciarRemedios, RemediosHoje, dosesDoDia } from './Alquimia'

// ===== Progresso de cada rotina fixa no dia =====

type DadosDia = Pick<ReturnType<typeof useStore>, 'heroi' | 'agua' | 'registros' | 'remedios' | 'doses'>

export function useProgresso() {
  return progressoDia(useStore(), isoDia())
}

/** Dia completo = água + remédios em dia + pelo menos 4 rotinas fixas cumpridas. */
export function diaCompleto(d: DadosDia, dia: string) {
  const p = progressoDia(d, dia)
  const ativas = ROTINAS.filter((r) => ligada(d.heroi?.config, r.id))
  const n = ativas.filter((r) => p[r.id].max > 0 && rotinaCompleta(r.id, p[r.id])).length
  const okAgua = !ligada(d.heroi?.config, 'agua') || rotinaCompleta('agua', p.agua)
  const okRem = !ligada(d.heroi?.config, 'remedios') || rotinaCompleta('remedios', p.remedios)
  return okAgua && okRem && n >= Math.min(4, ativas.length)
}

export function progressoDia({ heroi, agua, registros, remedios, doses }: DadosDia, hoje: string) {
  const c = cfg(heroi?.config)
  const regHoje = registros.filter((r) => r.dia === hoje)
  const min = (t: string) => regHoje.filter((r) => r.tipo === t).reduce((s, r) => s + (r.minutos ?? 0), 0)
  const itens = (t: string) => new Set(regHoje.filter((r) => r.tipo === t).map((r) => r.item))
  const ml = agua.filter((a) => a.dia === hoje).reduce((s, a) => s + a.ml, 0)
  const ds = dosesDoDia(remedios, doses, hoje)
  const sono = regHoje.find((r) => r.tipo === 'sono')

  const p: Record<RotinaFixa, { valor: number; max: number; texto: string }> = {
    agua: { valor: ml, max: heroi?.meta_agua_ml ?? 2000, texto: `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L` },
    refeicao: { valor: itens('refeicao').size, max: 3, texto: `${itens('refeicao').size}/3` },
    remedios: { valor: ds.filter((x) => x.tomada || x.pulada).length, max: ds.length, texto: ds.length ? `${ds.filter((x) => x.tomada).length}/${ds.length}` : '—' },
    movimento: { valor: min('movimento'), max: META_MOVIMENTO, texto: `${min('movimento')}/${META_MOVIMENTO} min` },
    casa: { valor: min('casa'), max: META_CASA, texto: `${min('casa')}/${META_CASA} min` },
    sono: { valor: sono?.minutos ?? 0, max: c.meta_sono_h * 60, texto: sono ? horasMin(sono.minutos ?? 0) : '—' },
    higiene: { valor: itens('higiene').size, max: 3, texto: `${itens('higiene').size}/3` },
    foco: { valor: min('foco'), max: c.meta_foco_min, texto: `${min('foco')}/${c.meta_foco_min} min` },
  }
  return p
}

export const horasMin = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`

/** Rotinas feitas no dia (para cristais / dia completo). */
export function rotinaCompleta(r: RotinaFixa, x: { valor: number; max: number }) {
  if (r === 'remedios') return x.max === 0 || x.valor >= x.max
  if (r === 'sono') return x.valor >= 360
  return x.valor >= x.max
}

// ===== Lista de rotinas da tela inicial: barra + botão =====

export function PainelRotinas() {
  const { heroi, beberAgua } = useStore()
  const { timer, restanteS, iniciar } = useTimer()
  const [aberta, setAberta] = useState<RotinaFixa | null>(null)
  useEffect(() => aoReceberAcao('rotina:', (r) => setAberta(r as RotinaFixa)), [])
  const p = useProgresso()
  if (!heroi) return null
  const ativas = ROTINAS.filter((r) => ligada(heroi.config, r.id))

  const rapido = (r: RotinaFixa) => {
    if (r === 'agua') { const copo = cfg(heroi?.config).copo_ml; return <button className="btn-rapido" onClick={() => beberAgua(copo)}>+{copo}</button> }
    if (r === 'movimento' || r === 'casa' || r === 'foco') {
      if (timer?.tipo === r) return <span className="btn-rapido rodando">{mmss(restanteS)}</span>
      return <button className="btn-rapido" disabled={!!timer} onClick={() => iniciar(r, r === 'movimento' ? META_MOVIMENTO : r === 'casa' ? META_CASA : POMODORO)}>▶</button>
    }
    return <button className="btn-rapido" onClick={() => setAberta(r)}>›</button>
  }

  return (
    <>
      <ul className="rotinas">
        {ativas.map((r) => {
          const x = p[r.id]
          const ok = x.max > 0 && rotinaCompleta(r.id, x)
          return (
            <li key={r.id} className={`rotina ${ok ? 'ok' : ''}`}>
              <button className="rotina-corpo" onClick={() => setAberta(r.id)}>
                <span className="rotina-icone">{r.icone}</span>
                <span className="rotina-info">
                  <span className="rotina-topo"><b>{r.nome}</b><small>{ok ? '✔ ' : ''}{x.texto}</small></span>
                  <Barra rotulo="" valor={x.valor} max={Math.max(1, x.max)} tipo={r.id === 'agua' ? 'agua' : 'rot'} semNumero />
                </span>
              </button>
              {rapido(r.id)}
            </li>
          )
        })}
      </ul>
      {aberta && <PainelRotina rotina={aberta} aoFechar={() => setAberta(null)} />}
    </>
  )
}

function PainelRotina({ rotina, aoFechar }: { rotina: RotinaFixa; aoFechar: () => void }) {
  const r = ROTINAS.find((x) => x.id === rotina)!
  return (
    <Modal aberto aoFechar={aoFechar} titulo={r.nome.toUpperCase()}>
      {rotina === 'agua' && <CartaoAgua />}
      {rotina === 'remedios' && <><RemediosHoje /><GerenciarRemedios /></>}
      {rotina === 'refeicao' && <Itens tipo="refeicao" />}
      {rotina === 'higiene' && <Itens tipo="higiene" />}
      {(rotina === 'movimento' || rotina === 'casa' || rotina === 'foco') && <Tempo tipo={rotina} aoFechar={aoFechar} />}
      {rotina === 'sono' && <Sono />}
    </Modal>
  )
}

function Itens({ tipo }: { tipo: 'refeicao' | 'higiene' }) {
  const { heroi, registros, alternarItem } = useStore()
  const hoje = isoDia()
  const feitos = new Set(registros.filter((r) => r.dia === hoje && r.tipo === tipo).map((r) => r.item))
  const horas = cfg(heroi?.config).refeicoes as Record<string, string>
  const lista = tipo === 'refeicao' ? REFEICOES : HIGIENE
  return (
    <>
      <ul className="lista">
        {lista.map((i) => (
          <li key={i.id} className={`item ${feitos.has(i.id) ? 'feito' : ''}`}>
            <span className="item-titulo">{i.nome}{tipo === 'refeicao' && <small> · {horas[i.id]}</small>}</span>
            <Check marcado={feitos.has(i.id)} rotulo={i.nome} aoClicar={() => alternarItem(tipo, i.id)} />
          </li>
        ))}
      </ul>
      <p className="sub-claro">{tipo === 'refeicao' ? 'Cada refeição: +8 HP e +5 XP. Horários dos lembretes: aba Herói › Rotinas.' : 'Cada item: +4 HP e +3 XP.'}</p>
    </>
  )
}

function Tempo({ tipo, aoFechar }: { tipo: 'movimento' | 'casa' | 'foco'; aoFechar: () => void }) {
  const { registros, registrarTempo, apagarRegistro } = useStore()
  const { timer, iniciar } = useTimer()
  const hoje = registros.filter((r) => r.dia === isoDia() && r.tipo === tipo)
  const padrao = tipo === 'movimento' ? META_MOVIMENTO : tipo === 'casa' ? META_CASA : POMODORO
  const textos = {
    movimento: 'Caminhar, alongar, dançar, academia… qualquer coisa que mexa o corpo. 30 min por dia. Cada minuto: +0,5 HP.',
    casa: 'Só 10 minutos. Escolha um cantinho (pia, mesa, cama) e pare quando o tempo acabar. Cada minuto: +1 MP.',
    foco: 'Pomodoro: 25 min de foco, 5 de pausa. Deixe o celular longe. Cada minuto: +0,4 MP.',
  }
  return (
    <div className="form">
      <p className="sub-claro">{textos[tipo]}</p>
      {timer ? (
        <p className="msg">{timer.tipo === tipo ? 'O cronômetro já está rodando (barra no topo).' : 'Já tem outro cronômetro rodando. Termine ele primeiro.'}</p>
      ) : (
        <button className="btn btn-principal" onClick={() => { iniciar(tipo, padrao); aoFechar() }}>▶ COMEÇAR {padrao} MIN</button>
      )}
      <div className="campo">
        <span>Já fiz sem cronômetro:</span>
        <div className="segmentos">
          {(tipo === 'casa' ? [5, 10, 20, 30] : tipo === 'foco' ? [25, 50, 90] : [10, 20, 30, 60]).map((m) => (
            <button key={m} onClick={() => registrarTempo(tipo, m)}>+{m} min</button>
          ))}
        </div>
      </div>
      {hoje.length > 0 && (
        <ul className="lista">
          {hoje.map((r) => (
            <li key={r.id} className="item">
              <span className="item-titulo">{r.minutos} min <small>· {hora(r.created_at)} · +{r.xp} XP</small></span>
              <button className="btn-x" onClick={() => confirm('Apagar este registro?') && apagarRegistro(r.id)} aria-label="Apagar">✕</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const CHAVE_SONO = 'lifegaming-dormiu'

function Sono() {
  const { heroi, registros, registrarSono } = useStore()
  const c = cfg(heroi?.config)
  const hoje = isoDia()
  const reg = registros.find((r) => r.dia === hoje && r.tipo === 'sono')
  const [dormiu, setDormiu] = useState<string | null>(localStorage.getItem(CHAVE_SONO))
  const [manual, setManual] = useState(false)
  const [ini, setIni] = useState(c.dormir)
  const [fim, setFim] = useState('07:00')

  const acordei = async () => {
    if (!dormiu) return
    await registrarSono(new Date(dormiu), new Date())
    localStorage.removeItem(CHAVE_SONO)
    setDormiu(null)
  }
  const salvarManual = async () => {
    const [fh, fm] = fim.split(':').map(Number)
    const [ih, im] = ini.split(':').map(Number)
    const base = new Date()
    const f = new Date(base.getFullYear(), base.getMonth(), base.getDate(), fh, fm)
    let i = new Date(base.getFullYear(), base.getMonth(), base.getDate(), ih, im)
    if (i >= f) i = somaDias(i, -1)
    await registrarSono(i, f)
    setManual(false)
  }

  return (
    <div className="form">
      {reg && <p className="msg">Esta noite: <b>{horasMin(reg.minutos ?? 0)}</b> de sono (+{reg.hp} HP). Meta: {c.meta_sono_h}h.</p>}
      {dormiu ? (
        <>
          <p className="sub-claro">Dormiu às {hora(dormiu)}. Bom dia!</p>
          <button className="btn btn-principal" onClick={acordei}>☀ ACORDEI</button>
          <button className="btn btn-link" onClick={() => { localStorage.removeItem(CHAVE_SONO); setDormiu(null) }}>Cancelar</button>
        </>
      ) : (
        <button className="btn btn-principal" onClick={() => { const t = new Date().toISOString(); localStorage.setItem(CHAVE_SONO, t); setDormiu(t) }}>🌙 VOU DORMIR AGORA</button>
      )}
      {!manual ? (
        <button className="btn" onClick={() => setManual(true)}>Anotar horários da noite</button>
      ) : (
        <>
          <div className="linha">
            <label>Dormi às<input type="time" value={ini} onChange={(e) => setIni(e.target.value)} /></label>
            <label>Acordei às<input type="time" value={fim} onChange={(e) => setFim(e.target.value)} /></label>
          </div>
          <button className="btn btn-principal" onClick={salvarManual}>▶ SALVAR NOITE</button>
        </>
      )}
      <p className="sub-claro">7h ou mais: +25 HP · 6h: +15 HP · 5h: +5 HP. Lembrete 30 min antes das {c.dormir}.</p>
      {!reg && !dormiu && <Vazio>Nenhuma noite registrada hoje.</Vazio>}
    </div>
  )
}
