import { PainelRecompensas } from '../components/Recompensas'
import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { ROTINAS, cfg, contagemHumor, cristais, nivelDe, sentimento, sequencia } from '../lib/game'
import { px, DIAS_CURTOS, inicioSemana, isoDia, somaDias, deIsoDia, dataBonita, hora } from '../lib/dates'
import { permissaoAtual, pedirPermissao } from '../lib/notify'
import { sairDaConta } from '../lib/push'
import { LocalNotifications } from '@capacitor/local-notifications'
import { ExcluirConta } from '../components/ExcluirConta'
import { IasConectadas } from '../components/IasConectadas'
import { SITE } from '../lib/projeto'
import type { Config, RotinaFixa } from '../lib/types'
import { Barra, Caixa, Modal, Vazio } from '../components/ui'
import { OQueTeCansa } from '../components/Aprendizado'
import { ListaClasses, TesteClasse } from '../components/TesteClasse'
import { SaudeConfig } from '../components/SaudeConfig'
import { classeDe } from '../lib/classes'
import { COLORIVEIS, CORES_ORIGINAIS, DesenhoPersonagem, Personagem, PERSONAGENS, personagemDe } from '../components/Personagem'
import { PARTES, type Cores } from '../lib/pintura'
import { TEMAS, aplicarTema, temaAtual, type Tema } from '../tema/tema'
import { diaCompleto } from './Rotinas'
import { ConfigAgua, GerenciarRemedios, RemediosHoje } from './Alquimia'
import { OPCOES_ADIAR, type ModoAdiar } from '../lib/adiar'
import { motorLigado, nivelAjuda } from '../lib/motorApp'
import { NIVEIS_AJUDA, aplicarMudancas, mudancasDoNivel } from '../lib/ajuda'
import type { NivelAjuda } from '../lib/types'

export function useCristais() {
  const s = useStore()
  return useMemo(() => {
    if (!s.heroi) return 0
    const dias = new Set(s.pontos.map((p) => p.dia))
    const completos = [...dias].filter((d) => diaCompleto(s, d))
    return cristais(completos)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.heroi, s.pontos, s.agua, s.registros, s.remedios, s.doses])
}

const ORIGEM: Record<string, string> = { diario: 'do dia', tarefa: 'após tarefa', habito: 'após hábito', compromisso: 'após compromisso' }

export function Heroi() {
  const { heroi, pontos, xpTotal, escudos, humores, medidas, recarregar, avisar, alternarEscudo, pedirHumor } = useStore()
  const [perm, setPerm] = useState<string>('…')
  const [exato, setExato] = useState<string>('…')
  const [excluir, setExcluir] = useState(false)
  const [ias, setIas] = useState(false)
  const [editHeroi, setEditHeroi] = useState(false)
  const [medir, setMedir] = useState(false)
  const [rotinas, setRotinas] = useState(false)
  const [aguaCfg, setAguaCfg] = useState(false)
  const [adiarCfg, setAdiarCfg] = useState(false)
  const [motorCfg, setMotorCfg] = useState(false)
  const [cansaco, setCansaco] = useState(false)
  const [teste, setTeste] = useState(false)
  const [saudeCfg, setSaudeCfg] = useState(false)
  const [ajudaCfg, setAjudaCfg] = useState(false)
  const [visualCfg, setVisualCfg] = useState(false)
  const [periodo, setPeriodo] = useState(30)
  const nCristais = useCristais()

  useEffect(() => {
    permissaoAtual().then((p) => {
      setPerm(p)
      if (p !== 'web') LocalNotifications.checkExactNotificationSetting().then((r) => setExato(r.exact_alarm)).catch(() => setExato('granted'))
    })
  }, [])
  if (!heroi) return null

  const lv = nivelDe(xpTotal)
  const classe = classeDe(heroi.classe)
  const semana = isoDia(inicioSemana())
  const xpSemana = pontos.filter((c) => c.dia >= semana).reduce((s, c) => s + c.xp, 0)
  const hoje = isoDia()

  const dias = Array.from({ length: 7 }, (_, i) => somaDias(new Date(), i - 6))
  const porDia = dias.map((d) => pontos.filter((c) => c.dia === isoDia(d)).reduce((s, c) => s + c.xp, 0))
  const maxDia = Math.max(50, ...porDia)

  const contagem = contagemHumor(humores, isoDia(somaDias(new Date(), -periodo + 1)))
  const totalHumor = contagem.reduce((s, c) => s + c.n, 0)
  const maxHumor = Math.max(1, ...contagem.map((c) => c.n))

  const ultima = medidas[0]
  const valor = (k: 'peso' | 'gordura' | 'massa_magra' | 'cintura') => medidas.find((m) => m[k] != null)?.[k] ?? null
  const peso = valor('peso')
  const imc = peso && heroi.altura_cm ? peso / (heroi.altura_cm / 100) ** 2 : null
  const missaoMedidas = medidas.some((m) => m.dia >= semana)

  async function ativarLembretes() {
    const ok = await pedirPermissao()
    setPerm(ok ? 'granted' : 'denied')
    if (ok) { await recarregar(); avisar('🔔 Lembretes ativados!') }
  }

  async function ativarExato() {
    try {
      const r = await LocalNotifications.changeExactNotificationSetting()
      setExato(r.exact_alarm)
      if (r.exact_alarm === 'granted') { await recarregar(); avisar('⏰ Avisos no horário exato ativados!') }
    } catch { /* aparelho sem essa tela */ }
  }

  return (
    <div className="tela">
      <header className="topo"><h1>HEROI</h1></header>

      <Caixa className="cartao-heroi">
        <Personagem config={heroi.config} classe={heroi.classe} tamanho={104} pulando />
        <div style={{ flex: 1 }}>
          <p className="nome-grande">{px(heroi.nome)}</p>
          <p className="sub-claro">{classe ? `${classe.emoji} ${classe.nome}` : heroi.classe} · Nível {lv.nivel}</p>
          <Barra rotulo="XP" valor={lv.xpNoNivel} max={lv.xpNecessario} tipo="xp" />
          <small className="sub-claro">{classe?.legenda}</small>
          <button className="btn btn-link" onClick={() => setEditHeroi(true)}>Editar nome / classe</button>
          <button className="btn btn-link" onClick={() => setTeste(true)}>🎲 {heroi.config?.perfil ? 'Refazer o teste de classe' : 'Fazer o teste de classe'}</button>
        </div>
      </Caixa>

      <div className="numeros n4">
        <div className="numero"><strong>{xpTotal}</strong><small>XP total</small></div>
        <div className="numero"><strong>{sequencia(pontos, new Date(), escudos)}</strong><small>dias seguidos</small></div>
        <div className="numero"><strong>💎{nCristais}</strong><small>cristais</small></div>
        <div className="numero"><strong>{xpSemana}</strong><small>XP semana</small></div>
      </div>
      <p className="sub nota">💎 1 cristal por dia completo: meta de água + remédios em dia + 4 rotinas cumpridas.</p>

      <ResumoRemedios />

      <Caixa titulo="HUMOR">
        <div className="segmentos">
          {[7, 30, 90].map((p) => <button key={p} className={periodo === p ? 'on' : ''} onClick={() => setPeriodo(p)}>{p} dias</button>)}
        </div>
        {totalHumor === 0 ? <Vazio>Nenhum registro nesse período.</Vazio> : (
          <>
            <p className="sub-claro" style={{ margin: '10px 0 6px' }}>O que você mais sentiu: <b>{contagem[0].emoji} {contagem[0].nome}</b> ({Math.round((contagem[0].n / totalHumor) * 100)}%)</p>
            <ul className="humor-grafico">
              {contagem.filter((c) => c.n > 0).map((c) => (
                <li key={c.id}>
                  <span className="hg-nome">{c.emoji} {c.nome}</span>
                  <span className="hg-trilho"><span style={{ width: `${(c.n / maxHumor) * 100}%`, background: c.cor }} /></span>
                  <span className="hg-n">{c.n}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="faixa-humor" aria-label="Humor dos últimos 14 dias">
          {Array.from({ length: 14 }, (_, i) => isoDia(somaDias(new Date(), i - 13))).map((d) => {
            const h = humores.filter((x) => x.dia === d)
            const top = h.length ? contagemHumor(h, d)[0] : null
            return <span key={d} title={d}><b>{top ? top.emoji : '·'}</b><small>{DIAS_CURTOS[deIsoDia(d).getDay()]}</small></span>
          })}
        </div>
        <button className="btn" onClick={() => pedirHumor('diario')}>+ Registrar humor agora</button>
        {humores.length > 0 && (
          <details className="historico">
            <summary>Histórico</summary>
            <ul className="lista">
              {humores.slice(0, 40).map((h) => (
                <li key={h.id} className="item">
                  <span>{sentimento(h.sentimento).emoji}</span>
                  <span className="item-titulo">{sentimento(h.sentimento).nome}<small> · {dataBonita(deIsoDia(h.dia))} {hora(h.created_at)} · {ORIGEM[h.origem]}{h.referencia ? `: ${h.referencia}` : ''}</small></span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Caixa>

      <Caixa titulo="CORPO">
        <div className={`missao-semanal ${missaoMedidas ? 'feita' : ''}`}>
          {missaoMedidas ? '✔ Missão semanal cumprida: medidas registradas.' : '📏 Missão semanal: registrar suas medidas (+30 XP).'}
        </div>
        <div className="medidas">
          <div><small>Altura</small><b>{heroi.altura_cm ? `${heroi.altura_cm} cm` : '—'}</b></div>
          <div><small>Peso</small><b>{peso != null ? `${num(peso)} kg` : '—'}</b></div>
          <div><small>IMC</small><b>{imc ? num(imc) : '—'}</b></div>
          <div><small>Gordura</small><b>{valor('gordura') != null ? `${num(valor('gordura')!)}%` : '—'}</b></div>
          <div><small>Massa magra</small><b>{valor('massa_magra') != null ? `${num(valor('massa_magra')!)} kg` : '—'}</b></div>
          <div><small>Cintura</small><b>{valor('cintura') != null ? `${num(valor('cintura')!)} cm` : '—'}</b></div>
        </div>
        {ultima && <p className="sub-claro">Última medição: {dataBonita(deIsoDia(ultima.dia))}</p>}
        <button className="btn btn-principal" onClick={() => setMedir(true)}>📏 REGISTRAR MEDIDAS</button>
        {medidas.length > 1 && (
          <details className="historico">
            <summary>Histórico</summary>
            <table className="tabela">
              <thead><tr><th>Dia</th><th>Peso</th><th>Gord.</th><th>Magra</th><th>Cint.</th></tr></thead>
              <tbody>
                {medidas.slice(0, 20).map((m) => (
                  <tr key={m.id}><td>{m.dia.slice(8, 10)}/{m.dia.slice(5, 7)}</td><td>{m.peso ?? '—'}</td><td>{m.gordura ?? '—'}</td><td>{m.massa_magra ?? '—'}</td><td>{m.cintura ?? '—'}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </Caixa>

      <Caixa titulo="ÚLTIMOS 7 DIAS (XP)">
        <div className="grafico">
          {dias.map((d, i) => (
            <div key={i} className="coluna">
              <small>{porDia[i] || ''}</small>
              <div className="coluna-barra" style={{ height: `${(porDia[i] / maxDia) * 80}%` }} />
              <small>{DIAS_CURTOS[d.getDay()]}</small>
            </div>
          ))}
        </div>
      </Caixa>

      <PainelRecompensas />

      <Caixa titulo="AJUSTES">
        <button className="btn" onClick={() => setVisualCfg(true)}>🎨 Visual e personagem: {TEMAS.find((t) => t.id === temaAtual())?.nome}</button>
        <button className="btn" onClick={() => setAguaCfg(true)}>💧 Água: copo padrão ({cfg(heroi?.config).copo_ml} ml), meta e lembretes</button>
        <button className="btn" onClick={() => setRotinas(true)}>⚙ Rotinas fixas, refeições e sono</button>
        <button className="btn" onClick={() => setAdiarCfg(true)}>⏭ Adiar tarefa (notificação): {OPCOES_ADIAR.find((o) => o.id === cfg(heroi?.config).adiar_para)?.nome}</button>
        <button className="btn" onClick={() => setAjudaCfg(true)}>🧠 Nível de ajuda: {NIVEIS_AJUDA.find((n) => n.id === nivelAjuda(heroi?.config))?.nome}</button>
        <button className="btn" onClick={() => setMotorCfg(true)}>🎲 Modo RPG: {motorLigado(heroi?.config) ? 'ligado' : 'desligado'}</button>
        {motorLigado(heroi?.config) && <button className="btn" onClick={() => setCansaco(true)}>😓 O que te cansa</button>}
        {motorLigado(heroi?.config) && <button className="btn" onClick={() => setSaudeCfg(true)}>❤ Health Connect: {heroi?.config?.saude?.ligado ? 'ligado' : 'desligado'}</button>}
        <button className="btn" onClick={alternarEscudo}>{escudos.includes(hoje) ? '🛡 Desligar Modo Recuperação' : '🛡 Ativar Modo Recuperação hoje'}</button>
        <small className="sub-claro">Modo Recuperação (escudo): um dia que não conta. Nada tira XP (a energia continua real), o que fizer ainda dá XP, nenhuma notificação toca e a sequência não quebra. Você ganha 1 por semana (toda segunda) e guarda até 2.</small>
        {perm === 'web' ? (
          <p className="sub-claro">Os lembretes funcionam no app instalado no celular.</p>
        ) : perm === 'granted' ? (
          <>
            <p className="sub-claro">🔔 Lembretes ativados.</p>
            {exato !== 'granted' && exato !== '…' && (
              <>
                <p className="sub-claro">⏰ Sem a permissão de horário exato, os avisos podem chegar alguns minutos atrasados.</p>
                <button className="btn" onClick={ativarExato}>⏰ Avisar no horário exato</button>
              </>
            )}
          </>
        ) : (
          <>
            <p className="sub-claro">{perm === 'denied' ? 'Notificações bloqueadas. Libere em Configurações › Apps › LifeGaming › Notificações.' : 'Ative para ser avisado de remédios, refeições, água e compromissos.'}</p>
            <button className="btn btn-principal" onClick={ativarLembretes}>🔔 Ativar lembretes</button>
          </>
        )}
      </Caixa>

      <Caixa titulo="PRIVACIDADE">
        <a className="btn" href={`${SITE}privacidade/`} target="_blank" rel="noreferrer">🔒 Política de privacidade</a>
        <a className="btn" href={`${SITE}termos/`} target="_blank" rel="noreferrer">📄 Termos de uso</a>
        <button className="btn" onClick={() => setIas(true)}>🤖 IAs conectadas (Claude e outras)</button>
        <button className="btn btn-perigo" onClick={() => setExcluir(true)}>🗑 Excluir minha conta</button>
      </Caixa>

      <button className="btn btn-perigo" onClick={() => sairDaConta()}>Sair da conta</button>
      <p className="versao">LifeGaming v4.2</p>

      {ias && <IasConectadas aoFechar={() => setIas(false)} />}
      {excluir && <ExcluirConta aoFechar={() => setExcluir(false)} />}
      {editHeroi && <EditarHeroi aoFechar={() => setEditHeroi(false)} />}
      {medir && <MedidasForm aoFechar={() => setMedir(false)} />}
      {rotinas && <ConfigRotinas aoFechar={() => setRotinas(false)} />}
      {aguaCfg && <ConfigAgua aoFechar={() => setAguaCfg(false)} />}
      {adiarCfg && <ConfigAdiar aoFechar={() => setAdiarCfg(false)} />}
      {cansaco && <OQueTeCansa aoFechar={() => setCansaco(false)} />}
      {teste && <TesteClasse aoFechar={() => setTeste(false)} />}
      {saudeCfg && <SaudeConfig aoFechar={() => setSaudeCfg(false)} />}
      {motorCfg && <ConfigMotor aoFechar={() => setMotorCfg(false)} />}
      {ajudaCfg && <ConfigAjuda aoFechar={() => setAjudaCfg(false)} />}
      {visualCfg && <ConfigVisual aoFechar={() => setVisualCfg(false)} />}
    </div>
  )
}

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

function EditarHeroi({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarHeroi } = useStore()
  const [nome, setNome] = useState(heroi?.nome ?? '')
  const [classe, setClasse] = useState(classeDe(heroi?.classe) ? heroi!.classe : 'aventureiro')
  return (
    <Modal aberto aoFechar={aoFechar} titulo="EDITAR HERÓI">
      <div className="form">
        <label>Nome<input maxLength={24} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
        <ListaClasses atual={classe} aoEscolher={(c) => setClasse(c.id)} />
        <button className="btn btn-principal" disabled={!nome.trim()} onClick={async () => { await salvarHeroi({ nome: nome.trim(), classe }); aoFechar() }}>▶ SALVAR</button>
      </div>
    </Modal>
  )
}

function MedidasForm({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarHeroi, registrarMedidas } = useStore()
  const [altura, setAltura] = useState(heroi?.altura_cm ? String(heroi.altura_cm) : '')
  const [v, setV] = useState({ peso: '', gordura: '', massa_magra: '', cintura: '' })
  const n = (s: string) => (s.trim() ? Number(s.replace(',', '.')) : null)
  const algum = Object.values(v).some((x) => x.trim())

  async function salvar() {
    const alt = n(altura)
    if (alt && alt !== heroi?.altura_cm) await salvarHeroi({ altura_cm: Math.round(alt) })
    if (algum) await registrarMedidas({ peso: n(v.peso), gordura: n(v.gordura), massa_magra: n(v.massa_magra), cintura: n(v.cintura) })
    aoFechar()
  }

  const campo = (k: keyof typeof v, rotulo: string, unid: string) => (
    <label>{rotulo} ({unid})<input inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
  )
  return (
    <Modal aberto aoFechar={aoFechar} titulo="MEDIDAS DE HOJE">
      <div className="form">
        <label>Altura (cm)<input inputMode="numeric" value={altura} onChange={(e) => setAltura(e.target.value)} /></label>
        <div className="linha">{campo('peso', 'Peso', 'kg')}{campo('cintura', 'Cintura', 'cm')}</div>
        <div className="linha">{campo('gordura', 'Gordura', '%')}{campo('massa_magra', 'Massa magra', 'kg')}</div>
        <small className="sub-claro">Preencha só o que você souber. Gordura e massa magra vêm de balança de bioimpedância.</small>
        <button className="btn btn-principal" disabled={!algum && !altura} onClick={salvar}>▶ SALVAR</button>
      </div>
    </Modal>
  )
}

function ConfigRotinas({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarConfig } = useStore()
  const c = cfg(heroi?.config)
  const [desl, setDesl] = useState<RotinaFixa[]>(c.desligadas)
  const [ref, setRef] = useState(c.refeicoes)
  const [lembRef, setLembRef] = useState(c.lembrar_refeicoes)
  const [dormir, setDormir] = useState(c.dormir)
  const [lembDormir, setLembDormir] = useState(c.lembrar_dormir)
  const [sonoH, setSonoH] = useState(c.meta_sono_h)

  const salvar = async () => {
    const novo: Config = { ...(heroi?.config ?? {}), desligadas: desl, refeicoes: ref, lembrar_refeicoes: lembRef, dormir, lembrar_dormir: lembDormir, meta_sono_h: sonoH }
    await salvarConfig(novo)
    aoFechar()
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo="ROTINAS FIXAS">
      <div className="form">
        <div className="campo">
          <span>Quais aparecem na tela inicial</span>
          <div className="liga-desliga">
            {ROTINAS.map((r) => {
              const on = !desl.includes(r.id)
              return <button key={r.id} className={on ? 'on' : ''} onClick={() => setDesl(on ? [...desl, r.id] : desl.filter((x) => x !== r.id))}>{r.icone} {r.nome}</button>
            })}
          </div>
        </div>
        <div className="campo">
          <span>Horário das refeições</span>
          <div className="linha">
            <label>Café<input type="time" value={ref.cafe} onChange={(e) => setRef({ ...ref, cafe: e.target.value })} /></label>
            <label>Almoço<input type="time" value={ref.almoco} onChange={(e) => setRef({ ...ref, almoco: e.target.value })} /></label>
            <label>Jantar<input type="time" value={ref.jantar} onChange={(e) => setRef({ ...ref, jantar: e.target.value })} /></label>
          </div>
          <label className="check-linha"><input type="checkbox" checked={lembRef} onChange={(e) => setLembRef(e.target.checked)} /> Lembrar na hora das refeições</label>
        </div>
        <div className="campo">
          <span>Sono</span>
          <div className="linha">
            <label>Hora de dormir<input type="time" value={dormir} onChange={(e) => setDormir(e.target.value)} /></label>
            <label>Meta (horas)<select value={sonoH} onChange={(e) => setSonoH(Number(e.target.value))}>{[6, 7, 8, 9].map((h) => <option key={h} value={h}>{h}h</option>)}</select></label>
          </div>
          <label className="check-linha"><input type="checkbox" checked={lembDormir} onChange={(e) => setLembDormir(e.target.checked)} /> Avisar 30 min antes de dormir</label>
        </div>
        <small className="sub-claro">Meta de água: toque em Água na tela inicial › ⚙ Meta e lembretes.</small>
        <button className="btn btn-principal" onClick={salvar}>▶ SALVAR</button>
      </div>
    </Modal>
  )
}


/** Máscara visual + personagem. Só aparência: pontos, textos e regras não mudam. */
function ConfigVisual({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarConfig } = useStore()
  const [original] = useState<Tema>(temaAtual) // lido uma vez só: a prévia muda o tema da página
  const [tema, setTema] = useState<Tema>(original)
  const [escolha, setEscolha] = useState<Record<Tema, string>>(() => ({
    escuro: personagemDe(heroi?.config, heroi?.classe ?? 'explorador', 'escuro'),
    claro: personagemDe(heroi?.config, heroi?.classe ?? 'explorador', 'claro'),
    alien: personagemDe(heroi?.config, heroi?.classe ?? 'explorador', 'alien'),
  }))
  const [cores, setCores] = useState<Record<string, Cores>>(() => ({ ...(heroi?.config?.cores_personagem ?? {}) }))
  const atual = escolha[tema]
  const trocarTema = (t: Tema) => { setTema(t); aplicarTema(t) } // prévia na hora
  const cancelar = () => { aplicarTema(original); aoFechar() }
  async function salvar() {
    await salvarConfig({ ...(heroi?.config ?? {}), tema, personagem: { ...(heroi?.config?.personagem ?? {}), ...escolha }, cores_personagem: cores })
    aoFechar()
  }
  return (
    <Modal aberto aoFechar={cancelar} titulo="VISUAL E PERSONAGEM">
      <div className="form">
        <small>Só muda a aparência. Pontos, tarefas e agenda continuam iguais. Os widgets da tela inicial seguem no visual escuro.</small>
        <div className="temas">
          {TEMAS.map((t) => (
            <button key={t.id} type="button" className={`tema-card ${tema === t.id ? 'on' : ''}`} onClick={() => trocarTema(t.id)} aria-pressed={tema === t.id}>
              <span className="tema-amostra" aria-hidden>{t.amostra.map((c) => <i key={c} style={{ background: c }} />)}</span>
              <strong>{t.nome}</strong>
              <small>{t.desc}</small>
            </button>
          ))}
        </div>
        <span className="campo"><span>Personagem neste visual</span></span>
        <div className="personagens">
          {PERSONAGENS[tema].map((p) => (
            <button key={p.id} type="button" className={`personagem ${escolha[tema] === p.id ? 'on' : ''}`} onClick={() => setEscolha((e) => ({ ...e, [tema]: p.id }))} aria-pressed={escolha[tema] === p.id}>
              <DesenhoPersonagem id={p.id} tamanho={64} pulando={escolha[tema] === p.id} cores={cores[p.id]} />
              <small>{p.nome}</small>
            </button>
          ))}
        </div>
        {COLORIVEIS.has(atual) && (
          <div className="skin">
            <DesenhoPersonagem id={atual} tamanho={120} cores={cores[atual]} />
            <div className="skin-cores">
              <span className="campo"><span>Cores</span></span>
              {PARTES.map((p) => (
                <label key={p.id} className="skin-cor">
                  <input type="color" value={cores[atual]?.[p.id] ?? CORES_ORIGINAIS[atual][p.id]}
                    onChange={(e) => { const v = e.target.value; setCores((c) => ({ ...c, [atual]: { ...c[atual], [p.id]: v } })) }} />
                  {p.nome}
                </label>
              ))}
              <button type="button" className="btn" onClick={() => setCores((c) => { const n = { ...c }; delete n[atual]; return n })}>↺ Cores originais</button>
            </div>
          </div>
        )}
        <button className="btn btn-principal" onClick={salvar}>▶ SALVAR</button>
        <button className="btn" onClick={cancelar}>Cancelar</button>
      </div>
    </Modal>
  )
}

function ConfigMotor({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarConfig } = useStore()
  const [ligado, setLigado] = useState(motorLigado(heroi?.config))
  async function salvar() {
    const base: Config = { ...(heroi?.config ?? {}) }
    if (ligado && !base.motor_v5_desde) base.motor_v5_desde = isoDia(new Date())
    if (!ligado) delete base.motor_v5_desde
    await salvarConfig(base)
    aoFechar()
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="MODO RPG">
      <div className="form">
        <label className="linha-check"><input type="checkbox" checked={ligado} onChange={(e) => setLigado(e.target.checked)} /> Ligar o Modo RPG</label>
        <small>Seu herói passa a ter energia de verdade: o dia começa conforme o seu sono, cada coisa que você faz gasta o HP (corpo) ou o MP (mente) que você disser, e comer, beber água e descansar recuperam. Serve para perceber o que te cansa e se regular. Atrasos e esquecimentos tiram XP. Nada é bloqueado.</small>
        <small>Conta a partir de hoje. Pode desligar a qualquer momento.</small>
        <button className="btn btn-principal" onClick={salvar}>▶ SALVAR</button>
      </div>
    </Modal>
  )
}

/** Nível de ajuda com o TDAH: quais hábitos básicos o app monta. Pergunta antes de mudar qualquer rotina. */
function ConfigAjuda({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarConfig } = useStore()
  const atual = nivelAjuda(heroi?.config)
  const desligadas = cfg(heroi?.config).desligadas
  const [nivel, setNivel] = useState<NivelAjuda>(atual)
  const mud = useMemo(() => mudancasDoNivel(nivel, desligadas), [nivel, desligadas])
  // Tudo vem marcado; a pessoa desmarca o que não quer mudar.
  const [pular, setPular] = useState<Set<RotinaFixa>>(new Set())
  const alternar = (r: RotinaFixa) => setPular((x) => { const n = new Set(x); if (n.has(r)) n.delete(r); else n.add(r); return n })
  const nomeDe = (r: RotinaFixa) => { const x = ROTINAS.find((y) => y.id === r)!; return `${x.icone} ${x.nome}` }
  async function salvar() {
    const novas = aplicarMudancas(desligadas, mud.ligar.filter((r) => !pular.has(r)), mud.desligar.filter((r) => !pular.has(r)))
    await salvarConfig({ ...(heroi?.config ?? {}), ajuda: nivel, desligadas: novas })
    aoFechar()
  }
  const lista = (titulo: string, rs: RotinaFixa[]) => rs.length > 0 && (
    <>
      <span className="campo"><span>{titulo}</span></span>
      {rs.map((r) => (
        <label key={r} className="linha-check"><input type="checkbox" checked={!pular.has(r)} onChange={() => alternar(r)} /> {nomeDe(r)}</label>
      ))}
    </>
  )
  return (
    <Modal aberto aoFechar={aoFechar} titulo="NÍVEL DE AJUDA">
      <div className="form">
        <small>Quanto o app monta de hábitos básicos para você. Não muda pontos nem notificações.</small>
        <div className="opcoes-adiar">
          {NIVEIS_AJUDA.map((n) => (
            <button key={n.id} type="button" className={`pilula ${nivel === n.id ? 'on' : ''}`} onClick={() => { setNivel(n.id); setPular(new Set()) }}>{n.nome}</button>
          ))}
        </div>
        <small>{NIVEIS_AJUDA.find((n) => n.id === nivel)!.desc}</small>
        {lista('Vai ligar', mud.ligar)}
        {lista('Vai desligar (o histórico e os pontos ficam)', mud.desligar)}
        {mud.ligar.length + mud.desligar.length === 0 && <small>Suas rotinas já batem com este nível. Nada muda.</small>}
        <small>Dá para ligar ou desligar cada uma depois em “Rotinas fixas, refeições e sono”.</small>
        <button className="btn btn-principal" onClick={salvar}>▶ SALVAR</button>
      </div>
    </Modal>
  )
}

function ConfigAdiar({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarConfig } = useStore()
  const [modo, setModo] = useState<ModoAdiar>(cfg(heroi?.config).adiar_para)
  return (
    <Modal aberto aoFechar={aoFechar} titulo="ADIAR TAREFA">
      <div className="form">
        <small>Quando a notificação de uma tarefa aparecer e você tocar em “⏭ Adiar”, ela vai para:</small>
        <div className="opcoes-adiar">
          {OPCOES_ADIAR.map((o) => (
            <button key={o.id} type="button" className={`pilula ${modo === o.id ? 'on' : ''}`} onClick={() => setModo(o.id)}>{o.nome}</button>
          ))}
        </div>
        <small>O horário da tarefa é mantido (menos em “1 hora”). “Dia livre” = primeiro dia sem compromissos nem tarefas na agenda.</small>
        <button className="btn btn-principal" onClick={async () => { await salvarConfig({ ...(heroi?.config ?? {}), adiar_para: modo }); aoFechar() }}>▶ SALVAR</button>
      </div>
    </Modal>
  )
}

/** No Herói, só um resumo + botão. A gestão completa abre num modal. */
function ResumoRemedios() {
  const { remedios } = useStore()
  const [aberto, setAberto] = useState(false)
  const baixos = remedios.filter((r) => r.estoque !== null && r.estoque < r.estoque_alerta)
  const doses = remedios.reduce((s, r) => s + r.horarios.length, 0)
  return (
    <Caixa titulo="💊 REMÉDIOS">
      <p className="sub-claro" style={{ margin: 0 }}>
        {remedios.length === 0 ? 'Nenhum remédio cadastrado.'
          : `${remedios.length} ${remedios.length === 1 ? 'remédio' : 'remédios'} · ${doses} ${doses === 1 ? 'dose' : 'doses'} por dia`}
      </p>
      {baixos.length > 0 && (
        <p className="aviso-obrigatorio" style={{ margin: '6px 0 0' }}>⚠ Acabando: {baixos.map((r) => r.nome).join(', ')}</p>
      )}
      <button className="btn" style={{ marginTop: 10, width: '100%' }} onClick={() => setAberto(true)}>💊 Abrir remédios ▶</button>
      {aberto && (
        <Modal aberto aoFechar={() => setAberto(false)} titulo="REMÉDIOS">
          <RemediosHoje semVazio />
          <GerenciarRemedios />
        </Modal>
      )}
    </Caixa>
  )
}
