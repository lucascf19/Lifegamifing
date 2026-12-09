import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { supabase } from '../lib/supabase'
import { CLASSES, nivelDe, sequencia } from '../lib/game'
import { px, DIAS_CURTOS, inicioSemana, isoDia, somaDias } from '../lib/dates'
import { permissaoAtual, pedirPermissao } from '../lib/notify'
import { Barra, Caixa, Modal } from '../components/ui'
import { Sprite } from '../components/Sprite'

export function Perfil() {
  const { heroi, pontos: conclusoes, xpTotal, recompensa, salvarRecompensa, resgatarRecompensa, recarregar, avisar } = useStore()
  const [perm, setPerm] = useState<string>('…')
  const [editRec, setEditRec] = useState(false)
  const [recTitulo, setRecTitulo] = useState('')
  const [recMeta, setRecMeta] = useState(300)

  useEffect(() => { permissaoAtual().then(setPerm) }, [])
  if (!heroi) return null

  const lv = nivelDe(xpTotal)
  const classe = CLASSES.find((c) => c.id === heroi.classe)
  const semana = isoDia(inicioSemana())
  const xpSemana = conclusoes.filter((c) => c.dia >= semana).reduce((s, c) => s + c.xp, 0)

  // Últimos 7 dias
  const dias = Array.from({ length: 7 }, (_, i) => somaDias(new Date(), i - 6))
  const porDia = dias.map((d) => conclusoes.filter((c) => c.dia === isoDia(d)).reduce((s, c) => s + c.xp, 0))
  const maxDia = Math.max(50, ...porDia)

  async function ativarLembretes() {
    const ok = await pedirPermissao()
    setPerm(ok ? 'granted' : 'denied')
    if (ok) { await recarregar(); avisar('🔔 Lembretes ativados!') }
  }

  async function salvarRec() {
    if (!recTitulo.trim()) return
    await salvarRecompensa(recTitulo.trim(), recMeta)
    setEditRec(false)
  }

  return (
    <div className="tela">
      <header className="topo"><h1>PERFIL</h1></header>

      <Caixa className="cartao-heroi">
        <Sprite classe={heroi.classe} tamanho={112} pulando />
        <div>
          <p className="nome-grande">{px(heroi.nome)}</p>
          <p className="sub">{classe?.nome ?? heroi.classe} · Nível {lv.nivel}</p>
          <Barra rotulo="XP" valor={lv.xpNoNivel} max={lv.xpNecessario} tipo="xp" />
        </div>
      </Caixa>

      <div className="numeros">
        <div className="numero"><strong>{xpTotal}</strong><small>XP total</small></div>
        <div className="numero"><strong>{sequencia(conclusoes)}</strong><small>sequência de dias</small></div>
        <div className="numero"><strong>{xpSemana}</strong><small>XP na semana</small></div>
      </div>

      <Caixa titulo="ÚLTIMOS 7 DIAS">
        <div className="grafico">
          {dias.map((d, i) => (
            <div key={i} className="coluna">
              <div className="coluna-barra" style={{ height: `${(porDia[i] / maxDia) * 100}%` }} title={`${porDia[i]} XP`} />
              <small>{DIAS_CURTOS[d.getDay()]}</small>
            </div>
          ))}
        </div>
      </Caixa>

      <Caixa titulo="RECOMPENSA DA SEMANA">
        {recompensa ? (
          <>
            <p className="recompensa-titulo">🎁 {recompensa.titulo}</p>
            <Barra rotulo="XP" valor={Math.min(xpSemana, recompensa.meta_xp)} max={recompensa.meta_xp} tipo="xp" />
            {recompensa.resgatada_em ? (
              <p className="sub">Resgatada! ✔ Defina outra na próxima semana.</p>
            ) : xpSemana >= recompensa.meta_xp ? (
              <button className="btn btn-principal" onClick={resgatarRecompensa}>🎁 RESGATAR</button>
            ) : (
              <p className="sub">Faltam {recompensa.meta_xp - xpSemana} XP.</p>
            )}
            {!recompensa.resgatada_em && (
              <button className="btn btn-link" onClick={() => { setRecTitulo(recompensa.titulo); setRecMeta(recompensa.meta_xp); setEditRec(true) }}>Editar</button>
            )}
          </>
        ) : (
          <>
            <p className="sub">Escolha algo que você realmente quer (um lanche, um jogo, um passeio) e uma meta de XP para esta semana.</p>
            <button className="btn btn-principal" onClick={() => { setRecTitulo(''); setRecMeta(300); setEditRec(true) }}>Definir recompensa</button>
          </>
        )}
      </Caixa>

      <Caixa titulo="LEMBRETES">
        {perm === 'web' ? (
          <p className="sub">Os lembretes funcionam no app instalado no celular.</p>
        ) : perm === 'granted' ? (
          <p className="sub">🔔 Ativados. Compromissos e missões com horário vão te avisar.</p>
        ) : (
          <>
            <p className="sub">{perm === 'denied' ? 'Notificações bloqueadas. Libere em Configurações › Apps › LifeGaming › Notificações.' : 'Ative para ser avisado antes dos compromissos.'}</p>
            <button className="btn btn-principal" onClick={ativarLembretes}>🔔 Ativar lembretes</button>
          </>
        )}
      </Caixa>

      <button className="btn btn-perigo" onClick={() => supabase.auth.signOut()}>Sair da conta</button>
      <p className="versao">LifeGaming v2</p>

      <Modal aberto={editRec} aoFechar={() => setEditRec(false)} titulo="RECOMPENSA DA SEMANA">
        <div className="form">
          <label>Recompensa<input autoFocus maxLength={120} value={recTitulo} onChange={(e) => setRecTitulo(e.target.value)} placeholder="Ex.: Pizza no sábado" /></label>
          <label>
            Meta de XP na semana
            <select value={recMeta} onChange={(e) => setRecMeta(Number(e.target.value))}>
              {[100, 200, 300, 400, 500, 750, 1000].map((n) => <option key={n} value={n}>{n} XP</option>)}
            </select>
          </label>
          <small className="sub">Referência: 1 missão fácil = 10 XP, média = 25, difícil = 50.</small>
          <button className="btn btn-principal" disabled={!recTitulo.trim()} onClick={salvarRec}>▶ SALVAR</button>
        </div>
      </Modal>
    </div>
  )
}
