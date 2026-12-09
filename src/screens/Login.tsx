import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Caixa } from '../components/ui'
import { Sprite } from '../components/Sprite'

export function Login() {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setOcupado(true)
    setMsg(null)
    const r = modo === 'entrar'
      ? await supabase.auth.signInWithPassword({ email, password: senha })
      : await supabase.auth.signUp({ email, password: senha })
    setOcupado(false)
    if (r.error) {
      setMsg(traduz(r.error.message))
    } else if (modo === 'criar' && !r.data.session) {
      setMsg('Conta criada! Confirme pelo link que chegou no seu e-mail e depois entre aqui.')
      setModo('entrar')
    }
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
          <label>
            Senha
            <input type="password" autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} required minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} />
          </label>
          {msg && <p className="msg">{msg}</p>}
          <button className="btn btn-principal" disabled={ocupado}>
            {ocupado ? '...' : modo === 'entrar' ? '▶ CONTINUAR AVENTURA' : '▶ NOVO JOGO'}
          </button>
          <button type="button" className="btn btn-link" onClick={() => { setModo(modo === 'entrar' ? 'criar' : 'entrar'); setMsg(null) }}>
            {modo === 'entrar' ? 'Não tem conta? Criar uma' : 'Já tenho conta'}
          </button>
        </form>
      </Caixa>
    </div>
  )
}

function traduz(m: string): string {
  if (/invalid login/i.test(m)) return 'E-mail ou senha incorretos.'
  if (/email not confirmed/i.test(m)) return 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).'
  if (/already registered/i.test(m)) return 'Esse e-mail já tem conta. Use "Já tenho conta".'
  if (/fetch|network/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet.'
  return m
}
