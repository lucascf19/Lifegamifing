// Página aberta pelo link "esqueci minha senha" do e-mail. O Supabase manda para cá com a
// sessão de recuperação no endereço (#access_token=…&type=recovery); aqui a pessoa escolhe a senha nova.
import { campo, el, supabase as criar, traduzir } from '../comum'

const supabase = criar(true)
const caixa = document.getElementById('caixa')!
const tela = (...filhos: Node[]) => caixa.replaceChildren(el('h1', '⚔ LifeGaming'), ...filhos)

function formulario(email: string) {
  const form = el('form')
  // Campo de e-mail (só leitura) para o gerenciador de senhas salvar a senha nova junto com a conta certa.
  const usuario = campo('email', 'E-mail', 'username'); usuario.value = email; usuario.readOnly = true
  const s1 = campo('password', 'Senha nova', 'new-password'); s1.minLength = 6
  const s2 = campo('password', 'Repita a senha nova', 'new-password'); s2.minLength = 6
  const botao = el('button', 'Salvar senha nova', 'botao')
  const erro = el('p', '', 'erro')
  form.append(usuario, s1, s2, botao, erro)
  form.onsubmit = async (ev) => {
    ev.preventDefault()
    erro.textContent = ''
    if (s1.value !== s2.value) { erro.textContent = 'As duas senhas não são iguais.'; return }
    botao.disabled = true
    const { error } = await supabase.auth.updateUser({ password: s1.value })
    botao.disabled = false
    if (error) { erro.textContent = 'Não deu: ' + traduzir(error.message); return }
    await supabase.auth.signOut({ scope: 'local' })
    tela(el('p', 'Pronto! Senha trocada. Volte para o app e entre com a senha nova.', 'ok'))
  }
  tela(el('p', 'Escolha uma senha nova para sua conta.'), form)
  s1.focus()
}

async function iniciar() {
  const erroUrl = new URLSearchParams(location.hash.slice(1)).get('error_description')
  if (erroUrl) {
    tela(el('p', 'Esse link expirou ou já foi usado. Peça outro no app, em "Esqueci minha senha".', 'erro'))
    return
  }
  // detectSessionInUrl lê o endereço ao iniciar; esperamos ele terminar.
  const { data } = await supabase.auth.getSession()
  if (data.session) formulario(data.session.user.email ?? '')
  else tela(el('p', 'Abra esta página pelo link que chegou no seu e-mail. Se ele expirou, peça outro no app, em "Esqueci minha senha".', 'erro'))
}

iniciar()
