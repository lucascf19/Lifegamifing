import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Caixa } from '../components/ui'
import { Sprite } from '../components/Sprite'
import { entrarComGoogle } from '../lib/loginGoogle'
import { SITE, SITE_APP } from '../lib/projeto'
import { novoConsentimento } from '../lib/consentimento'

export function Login() {
  const [modo, setModo] = useState<'entrar' | 'criar' | 'recuperar'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [aceite, setAceite] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setOcupado(true)
    setMsg(null)
    if (modo === 'recuperar') {
      // O link do e-mail abre a página da web, onde a pessoa escolhe a senha nova.
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${SITE_APP}redefinir-senha/` })
      setOcupado(false)
      // Mesma resposta exista ou não a conta: não revela quais e-mails estão cadastrados.
      setMsg(error && /fetch|network/i.test(error.message)
        ? traduz(error.message)
        : 'Se esse e-mail tiver conta, chegou um link para criar uma senha nova. Veja também o spam.')
      return
    }
    const r = modo === 'entrar'
      ? await supabase.auth.signInWithPassword({ email, password: senha })
      : await supabase.auth.signUp({ email, password: senha, options: { data: { consentimento: novoConsentimento() } } })
    setOcupado(false)
    if (r.error) {
      setMsg(traduz(r.error.message))
    } else if (modo === 'criar' && !r.data.session) {
      setMsg('Conta criada! Confirme pelo link que chegou no seu e-mail e depois entre aqui.')
      setModo('entrar')
    }
  }

  async function google() {
    setOcupado(true)
    setMsg(null)
    const erro = await entrarComGoogle()
    setOcupado(false)
    if (erro) setMsg(traduz(erro))
  }

  return (
    <div className="tela-login">
      <div className="logo">
        <span className="logo-life">LIFE</span>
        <span className="logo-gaming">GAMING</span>
      </div>
      <div className="login-sprites">
        <Sprite classe="guerreiro" tamanho={64} />
        <Sprite classe="mago" tamanho={64} />
        <Sprite classe="explorador" tamanho={64} />
      </div>
      <Caixa>
        <form onSubmit={enviar} className="form">
          <label>
            E-mail
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {modo !== 'recuperar' && <label>
            Senha
            <input type="password" autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} required minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} />
          </label>}
          {modo === 'criar' && (
            <label className="check-linha">
              <input type="checkbox" required checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
              <span>
                Li e concordo com os <a href={`${SITE}termos/`} target="_blank" rel="noreferrer">Termos de uso</a> e a
                {' '}<a href={`${SITE}privacidade/`} target="_blank" rel="noreferrer">Política de privacidade</a>, e autorizo o uso
                dos meus dados de saúde (humor, sono, remédios, água e medidas) para o app funcionar.
              </span>
            </label>
          )}
          {msg && <p className="msg">{msg}</p>}
          <button className="btn btn-principal" disabled={ocupado || (modo === 'criar' && !aceite)}>
            {ocupado ? '...' : modo === 'entrar' ? '▶ CONTINUAR AVENTURA' : modo === 'criar' ? '▶ NOVO JOGO' : '▶ ENVIAR LINK'}
          </button>
          <button type="button" className="btn btn-link" onClick={() => { setModo(modo === 'entrar' ? 'criar' : 'entrar'); setMsg(null) }}>
            {modo === 'entrar' ? 'Não tem conta? Criar uma' : 'Já tenho conta'}
          </button>
          {modo === 'entrar' && (
            <button type="button" className="btn btn-link" onClick={() => { setModo('recuperar'); setMsg(null) }}>
              Esqueci minha senha
            </button>
          )}

        </form>
        <div className="login-ou"><span>ou</span></div>
        <button type="button" className="btn btn-google" disabled={ocupado} onClick={google}>
          <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          Entrar com Google
        </button>
      </Caixa>
    </div>
  )
}

function traduz(m: string): string {
  if (/invalid login/i.test(m)) return 'E-mail ou senha incorretos.'
  if (/email not confirmed/i.test(m)) return 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).'
  if (/already registered/i.test(m)) return 'Esse e-mail já tem conta. Use "Já tenho conta".'
  if (/provider is not enabled|unsupported provider/i.test(m)) return 'Login com Google ainda não está ligado no servidor.'
  if (/fetch|network/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet.'
  return m
}
