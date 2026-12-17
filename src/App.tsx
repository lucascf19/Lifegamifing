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
import { Financeiro } from './screens/Financeiro'
import { Notas, Sobreposicoes } from './screens/Notas'
import { NotasProvider } from './lib/notas'
import { AgendaPublica } from './screens/AgendaPublica'
import { Nav, type Aba } from './components/Nav'
import { HumorModal } from './components/HumorModal'
import { Confete } from './components/Confete'
import { Festa } from './components/Festa'
import { DoseModal } from './components/DoseModal'
import { PonteWidget } from './components/PonteWidget'
import { Pendencias } from './components/Pendencias'
import { FeitoAntes } from './components/FeitoAntes'
import { consumirAcao, ouvirAcoesWidget, ouvirTodas } from './lib/ponte'
import { tokenDaUrl } from './lib/publico'
import { aplicarTema, ehTema } from './tema/tema'
import { Permissoes } from './components/Permissoes'
import { iniciarPush } from './lib/push'
import { ouvirRetornoGoogle } from './lib/loginGoogle'
import { temConsentimento } from './lib/consentimento'
import { ConsentimentoTela } from './components/ConsentimentoTela'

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
    const pararGoogle = ouvirRetornoGoogle()
    return () => { data.subscription.unsubscribe(); pararGoogle() }
  }, [])

  if (sessao === undefined) return <Carregando />
  if (!sessao) return <Login />
  if (!temConsentimento(sessao.user)) {
    return <ConsentimentoTela aoAceitar={() => supabase.auth.getSession().then(({ data }) => setSessao(data.session))} />
  }
  return (
    <StoreProvider userId={sessao.user.id} key={sessao.user.id}>
        <NotasProvider>
          <Jogo />
        </NotasProvider>
    </StoreProvider>
  )
}

function Jogo() {
  const { carregando, erro, heroi, aviso, recarregar } = useStore()
  const [aba, setAba] = useState<Aba>('inicio')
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
      window.scrollTo(0, 0)
    })
    const pararNativo = ouvirAcoesWidget()
    return () => { parar(); pararNativo() }
  }, [pronto])

  // Push da agenda do casal: liga quando o app abre ou volta para a frente (a permissão pode ter sido dada agora).
  useEffect(() => {
    if (!pronto) return
    const ligar = () => iniciarPush({
      aoChegar: () => { recarregar() },
      aoTocar: () => { recarregar(); setAba('calendario'); window.scrollTo(0, 0) },
    }).catch((e) => console.warn('push', e))
    ligar()
    const onVis = () => document.visibilityState === 'visible' && ligar()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [pronto, recarregar])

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
      <main className="conteudo">
        {aba === 'inicio' && <Inicio irPara={setAba} />}
        {aba === 'calendario' && <Agenda />}
        {aba === 'tarefas' && <Tarefas />}
        {aba === 'notas' && <Notas />}
        {aba === 'financeiro' && <Financeiro />}
        {aba === 'heroi' && <Heroi />}
      </main>
      <Sobreposicoes />
      <Pendencias />
      <HumorModal />
      <DoseModal />
      <Confete />
      <Festa />
      <Permissoes />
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
