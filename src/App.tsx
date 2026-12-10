import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import { StoreProvider, useStore } from './lib/store'
import { Login } from './screens/Login'
import { Criar } from './screens/Criar'
import { Inicio } from './screens/Inicio'
import { Agenda } from './screens/Agenda'
import { Tarefas } from './screens/Tarefas'
import { Heroi } from './screens/Heroi'
import { AgendaPublica } from './screens/AgendaPublica'
import { Nav, type Aba } from './components/Nav'
import { HumorModal } from './components/HumorModal'
import { Confete } from './components/Confete'
import { DoseModal } from './components/DoseModal'
import { BarraTimer, TimerProvider, useTimer } from './components/Timer'
import { PonteWidget } from './components/PonteWidget'
import { Pendencias } from './components/Pendencias'
import { FeitoAntes } from './components/FeitoAntes'
import { consumirAcao, ouvirAcoesWidget, ouvirTodas } from './lib/ponte'
import { META_CASA, META_MOVIMENTO, POMODORO } from './lib/game'
import { tokenDaUrl } from './lib/publico'
import { aplicarTema, ehTema } from './tema/tema'

export function App() {
  const token = tokenDaUrl()
  if (token) return <AgendaPublica token={token} />
  return <AppLogado />
}

function AppLogado() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (sessao === undefined) return <Carregando />
  if (!sessao) return <Login />
  return (
    <StoreProvider userId={sessao.user.id} key={sessao.user.id}>
      <TimerProvider>
        <Jogo />
      </TimerProvider>
    </StoreProvider>
  )
}

function Jogo() {
  const { carregando, erro, heroi, aviso, recarregar } = useStore()
  const [aba, setAba] = useState<Aba>('inicio')
  const { timer, iniciar } = useTimer()
  const pronto = !carregando && !!heroi
  // O tema salvo na conta vale em qualquer aparelho (o do aparelho só evita piscar na abertura).
  const temaConta = heroi?.config?.tema
  useEffect(() => { if (ehTema(temaConta)) aplicarTema(temaConta) }, [temaConta])

  // Toques nos widgets da tela inicial chegam aqui
  useEffect(() => {
    if (!pronto) return
    const parar = ouvirTodas((a) => {
      if (a.startsWith('aba:')) { const x = consumirAcao('aba:') as Aba; if (x) setAba(x) }
      else if (a.startsWith('dia:') || a.startsWith('grade:')) setAba('calendario')
      else if (a.startsWith('rotina:')) setAba('inicio')
      else if (a === 'nova_tarefa' || a.startsWith('tarefa:')) setAba('tarefas')
      else if (a.startsWith('timer:')) {
        const t = consumirAcao('timer:') as 'movimento' | 'casa' | 'foco' | null
        setAba('inicio')
        if (t && !timer) iniciar(t, t === 'movimento' ? META_MOVIMENTO : t === 'casa' ? META_CASA : POMODORO)
      }
      window.scrollTo(0, 0)
    })
    const pararNativo = ouvirAcoesWidget()
    return () => { parar(); pararNativo() }
  }, [pronto, timer, iniciar])

  if (carregando) return <Carregando />
  if (erro && !heroi) {
    return (
      <div className="centro">
        <p className="msg">Não consegui carregar seus dados.<br /><small>{erro}</small></p>
        <button className="btn btn-principal" onClick={recarregar}>Tentar de novo</button>
      </div>
    )
  }
  if (!heroi) return <Criar />

  return (
    <div className="app">
      <BarraTimer />
      <main className="conteudo">
        {aba === 'inicio' && <Inicio irPara={setAba} />}
        {aba === 'calendario' && <Agenda />}
        {aba === 'tarefas' && <Tarefas />}
        {aba === 'heroi' && <Heroi />}
      </main>
      <Pendencias />
      <HumorModal />
      <DoseModal />
      <Confete />
      <PonteWidget />
      <FeitoAntes />
      {aviso && <div className="aviso" role="status">{aviso}</div>}
      <Nav aba={aba} mudar={(a) => { setAba(a); window.scrollTo(0, 0) }} />
    </div>
  )
}

function Carregando() {
  return <div className="centro"><p className="carregando">CARREGANDO<span className="pisca">…</span></p></div>
}
