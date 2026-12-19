import { useEffect, useState } from 'react'
import { aoReceberAcao } from '../lib/ponte'
import { useStore } from '../lib/store'
import { cfg, ligada, HIGIENE, REFEICOES, ROTINAS } from '../lib/game'
import { hora, isoDia, somaDias } from '../lib/dates'
import type { RotinaFixa } from '../lib/types'
import { motorLigado } from '../lib/motorApp'
import { limiteRefeicao, NOMES_REFEICAO } from '../lib/refeicoes'
import { Barra, Check, Modal, Vazio } from '../components/ui'
import { CartaoAgua, GerenciarRemedios, RemediosHoje, dosesDoDia } from './Alquimia'

// ===== Progresso de cada rotina fixa no dia =====

type DadosDia = Pick<ReturnType<typeof useStore>, 'heroi' | 'agua' | 'registros' | 'remedios' | 'doses'>

export function useProgresso() {
  return progressoDia(useStore(), isoDia())
}

/** Dia completo = água + remédios em dia + pelo menos 3 rotinas fixas cumpridas. */
export function diaCompleto(d: DadosDia, dia: string) {
  const p = progressoDia(d, dia)
  const ativas = ROTINAS.filter((r) => ligada(d.heroi?.config, r.id))
  const n = ativas.filter((r) => p[r.id].max > 0 && rotinaCompleta(r.id, p[r.id])).length
  const okAgua = !ligada(d.heroi?.config, 'agua') || rotinaCompleta('agua', p.agua)
  const okRem = !ligada(d.heroi?.config, 'remedios') || rotinaCompleta('remedios', p.remedios)
  return okAgua && okRem && n >= Math.min(3, ativas.length)
}

export function progressoDia({ heroi, agua, registros, remedios, doses }: DadosDia, hoje: string) {
  const c = cfg(heroi?.config)
  const regHoje = registros.filter((r) => r.dia === hoje)
  // Refeição com "não vou comer" conta como resolvida (não fica pendente), mas não como comida.
  const itens = (t: string) => new Set(regHoje.filter((r) => r.tipo === t).map((r) => r.item))
  const comidas = regHoje.filter((r) => r.tipo === 'refeicao' && !r.pulada).length
  const ml = agua.filter((a) => a.dia === hoje).reduce((s, a) => s + a.ml, 0)
  const ds = dosesDoDia(remedios, doses, hoje)
  const sono = regHoje.find((r) => r.tipo === 'sono')

  const p: Record<RotinaFixa, { valor: number; max: number; texto: string }> = {
    agua: { valor: ml, max: heroi?.meta_agua_ml ?? 2000, texto: `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L` },
    refeicao: { valor: itens('refeicao').size, max: 3, texto: `${comidas}/3` },
    remedios: { valor: ds.filter((x) => x.tomada || x.pulada).length, max: ds.length, texto: ds.length ? `${ds.filter((x) => x.tomada).length}/${ds.length}` : '—' },
    sono: { valor: sono?.minutos ?? 0, max: c.meta_sono_h * 60, texto: sono ? horasMin(sono.minutos ?? 0) : '—' },
    higiene: { valor: itens('higiene').size, max: 3, texto: `${itens('higiene').size}/3` },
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
  const [aberta, setAberta] = useState<RotinaFixa | null>(null)
  useEffect(() => aoReceberAcao('rotina:', (r) => setAberta(r as RotinaFixa)), [])
  const p = useProgresso()
  if (!heroi) return null
  const ativas = ROTINAS.filter((r) => ligada(heroi.config, r.id))

  const rapido = (r: RotinaFixa) => {
    if (r === 'agua') { const copo = cfg(heroi?.config).copo_ml; return <button className="btn-rapido" onClick={() => beberAgua(copo)}>+{copo}</button> }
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
      {rotina === 'sono' && <Sono />}
    </Modal>
  )
}

function Itens({ tipo }: { tipo: 'refeicao' | 'higiene' }) {
  const { heroi, registros, alternarItem, pularRefeicao } = useStore()
  const hoje = isoDia()
  const regs = registros.filter((r) => r.dia === hoje && r.tipo === tipo)
  const feitos = new Set(regs.filter((r) => !r.pulada).map((r) => r.item))
  const puladas = new Set(regs.filter((r) => r.pulada).map((r) => r.item))
  const horas = cfg(heroi?.config).refeicoes as Record<string, string>
  const rpg = motorLigado(heroi?.config)
  const lista = tipo === 'refeicao' ? REFEICOES : HIGIENE
  const [quando, setQuando] = useState<string | null>(null)
  return (
    <>
      {quando && <QuandoComeu item={quando} horario={horas[quando] ?? '12:00'} aoFechar={() => setQuando(null)}
        aoEscolher={(d) => { setQuando(null); alternarItem('refeicao', quando, d) }} />}
      <ul className="lista">
        {lista.map((i) => (
          <li key={i.id} className={`item ${feitos.has(i.id) ? 'feito' : ''} ${puladas.has(i.id) ? 'pulada' : ''}`}>
            <span className="item-titulo">
              {i.nome}{tipo === 'refeicao' && <small> · {horas[i.id]}</small>}
              {puladas.has(i.id) && <small> · não vai comer</small>}
            </span>
            {tipo === 'refeicao' && rpg && !feitos.has(i.id) && (
              <button className={`pular-refeicao ${puladas.has(i.id) ? 'ativo' : ''}`} onClick={() => pularRefeicao(i.id)}
                aria-pressed={puladas.has(i.id)} title="Avisar que não vai comer: só o dano mínimo">
                {puladas.has(i.id) ? '↩ desfazer' : '🙅 não vou'}
              </button>
            )}
            <Check marcado={feitos.has(i.id)} rotulo={i.nome} aoClicar={() => {
              // Marcando depois do limite (Modo RPG): pergunta quando comeu.
              if (tipo === 'refeicao' && rpg && !feitos.has(i.id) && new Date() > limiteRefeicao(hoje, horas[i.id] ?? '12:00')) setQuando(i.id)
              else alternarItem(tipo, i.id)
            }} />
          </li>
        ))}
      </ul>
      <p className="sub-claro">{tipo === 'refeicao'
        ? (rpg
          ? 'Cada refeição: +8 HP e +5 XP. Sem registro 1h depois do horário: −5 XP e −5 HP, até −15 depois de 2h. Avisou que não vai comer: só −5. Ao marcar depois, você diz quando comeu: no horário, sem perda; atrasado, o dano some e o XP cai 10% por hora. Horários: aba Herói › Rotinas.'
          : 'Cada refeição: +8 HP e +5 XP. Horários dos lembretes: aba Herói › Rotinas.')
        : 'Cada item: +4 HP e +3 XP.'}</p>
    </>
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

/** Refeição marcada depois do horário: comeu na hora e só marcou agora, ou comeu atrasado? */
function QuandoComeu({ item, horario, aoFechar, aoEscolher }: { item: string; horario: string; aoFechar: () => void; aoEscolher: (d: Date) => void }) {
  const nome = (NOMES_REFEICAO[item] ?? 'refeição').toLowerCase()
  const agora = new Date()
  const [outro, setOutro] = useState(`${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`)
  const naHora = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), h, m || 0) }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="QUANDO VOCÊ COMEU?">
      <div className="form">
        <p className="dialogo-claro">Já passou do horário do {nome} ({horario.slice(0, 5)}). Quando você comeu?</p>
        <button className="btn btn-principal" onClick={() => aoEscolher(naHora(horario))}>🕐 No horário, só marquei agora</button>
        <button className="btn" onClick={() => aoEscolher(new Date())}>⏰ Agora há pouco (atrasado)</button>
        <label>Outro horário<input type="time" value={outro} onChange={(e) => setOutro(e.target.value)} /></label>
        <button className="btn" onClick={() => { const d = naHora(outro); aoEscolher(d > agora ? agora : d) }}>✔ Comi nesse horário</button>
        <small className="sub-claro">No horário: sem perda nenhuma. Atrasado: a comida recarrega normal, e o XP dela cai 10% a cada hora depois do limite.</small>
      </div>
    </Modal>
  )
}
