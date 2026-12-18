// v6 etapa 5: mini teste de classe (9 perguntas + preferência social), resultado e aviso no Início.
import { useState } from 'react'
import { useStore } from '../lib/store'
import { isoDia } from '../lib/dates'
import { CLASSES8, PERGUNTAS, classeDe, classeDosEixos, efeitos, resultado, type Classe, type EnergiaSocial } from '../lib/classes'
import { Caixa, Modal } from './ui'
import { Sprite } from './Sprite'

const CHAVE_DEPOIS = 'teste-classe-depois'

/** Aviso no Início para quem ainda não fez o teste ("Depois" esconde até amanhã). */
export function AvisoTesteClasse() {
  const { heroi } = useStore()
  const [aberto, setAberto] = useState(false)
  const [depois, setDepois] = useState(() => localStorage.getItem(CHAVE_DEPOIS) === isoDia())
  if (!heroi || heroi.config?.perfil || (depois && !aberto)) return null
  const novo = heroi.created_at?.slice(0, 10) === isoDia()
  return (
    <>
      {!depois && (
        <Caixa escura className="aviso-teste">
          <p className="dialogo">{novo ? '🎲 Descubra sua classe: 10 perguntas rápidas, sem certo nem errado.' : '🎲 As classes mudaram! Descubra a sua: 10 perguntas rápidas.'}</p>
          <div className="linha-botoes">
            <button className="btn btn-principal" onClick={() => setAberto(true)}>▶ FAZER AGORA</button>
            <button className="btn btn-link" onClick={() => { localStorage.setItem(CHAVE_DEPOIS, isoDia()); setDepois(true) }}>Depois</button>
          </div>
        </Caixa>
      )}
      {aberto && <TesteClasse aoFechar={() => setAberto(false)} />}
    </>
  )
}

const SOCIAL: { id: EnergiaSocial; nome: string }[] = [
  { id: 'gasta', nome: 'Gastam energia' },
  { id: 'recupera', nome: 'Recarregam' },
  { id: 'decido', nome: 'Depende: decido em cada uma' },
]

export function TesteClasse({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, salvarHeroi, salvarConfig } = useStore()
  const [resp, setResp] = useState<('a' | 'b')[]>([])
  const [social, setSocial] = useState<EnergiaSocial | null>(null)
  const [escolhendo, setEscolhendo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const passo = resp.length
  const total = PERGUNTAS.length + 1

  if (!heroi) return null
  const responder = (r: 'a' | 'b') => setResp([...resp, r])
  const voltar = () => (social ? setSocial(null) : setResp(resp.slice(0, -1)))

  async function salvar(cl: Classe) {
    if (!heroi || !social) return
    setSalvando(true)
    try {
      const e = resultado(resp)
      await salvarConfig({ ...heroi.config, perfil: { ...e, energia_social: social, feito_em: isoDia() } }, true)
      await salvarHeroi({ classe: cl.id })
      aoFechar()
    } finally { setSalvando(false) }
  }

  // Perguntas
  if (passo < PERGUNTAS.length || !social) {
    const p = PERGUNTAS[passo]
    return (
      <Modal aberto aoFechar={aoFechar} titulo={`TESTE · ${Math.min(passo + 1, total)}/${total}`}>
        {p ? (
          <>
            <p className="dialogo">{p.texto}</p>
            <div className="opcoes-teste">
              <button className="btn" onClick={() => responder('a')}>{p.a}</button>
              <button className="btn" onClick={() => responder('b')}>{p.b}</button>
            </div>
          </>
        ) : (
          <>
            <p className="dialogo">Encontros, conversas, festas: para você, no geral…</p>
            <div className="opcoes-teste">
              {SOCIAL.map((s) => <button key={s.id} className="btn" onClick={() => setSocial(s.id)}>{s.nome}</button>)}
            </div>
            <small className="sub-claro">Isso só define o ponto de partida. Em cada tarefa, hábito ou evento dá para marcar se gasta ou recupera.</small>
          </>
        )}
        {passo > 0 && <button className="btn btn-link" onClick={voltar}>◀ voltar</button>}
      </Modal>
    )
  }

  const e = resultado(resp)
  const cl = classeDosEixos(e.social, e.folego, e.ritmo)
  if (escolhendo) {
    return (
      <Modal aberto aoFechar={aoFechar} titulo="ESCOLHA SUA CLASSE">
        <p className="sub-claro">O teste sugeriu {cl.emoji} {cl.nome}, mas quem decide é você.</p>
        <ListaClasses atual={cl.id} aoEscolher={(c) => salvar(c)} desabilitado={salvando} />
      </Modal>
    )
  }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="SUA CLASSE">
      <div className="resultado-classe">
        <Sprite classe={cl.id} tamanho={104} pulando emocao="radiante" />
        <p className="nome-grande">{cl.emoji} {cl.nome}</p>
        <p className="sub-claro">{cl.legenda}</p>
      </div>
      <p className="dialogo">No Modo RPG, isso muda só o ponto de partida (você altera o que quiser):</p>
      <ul className="lista-efeitos">{efeitos(cl, social).map((t) => <li key={t}>{t}</li>)}</ul>
      <small className="sub-claro">XP nunca muda por classe.</small>
      <button className="btn btn-principal" disabled={salvando} onClick={() => salvar(cl)}>✔ É ESSA!</button>
      <button className="btn btn-link" disabled={salvando} onClick={() => setEscolhendo(true)}>Não me identifico · escolher outra</button>
    </Modal>
  )
}

/** As 8 classes com desenho, nome e legenda. */
export function ListaClasses({ atual, aoEscolher, desabilitado }: { atual: string; aoEscolher: (c: Classe) => void; desabilitado?: boolean }) {
  return (
    <div className="classes">
      {CLASSES8.map((c) => (
        <button key={c.id} type="button" disabled={desabilitado} className={`classe ${atual === c.id ? 'escolhida' : ''}`} onClick={() => aoEscolher(c)}>
          <Sprite classe={c.id} tamanho={56} pulando={atual === c.id} />
          <strong>{c.emoji} {c.nome}</strong>
          <small>{c.legenda}</small>
        </button>
      ))}
    </div>
  )
}

export const nomeClasse = (id: string) => { const c = classeDe(id); return c ? `${c.emoji} ${c.nome}` : id }
