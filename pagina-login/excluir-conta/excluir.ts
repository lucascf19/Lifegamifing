// Excluir a conta pela web (exigência da Play: precisa funcionar mesmo sem o app instalado).
// A pessoa entra com e-mail e senha, digita EXCLUIR e a função excluir_minha_conta (v19) apaga tudo.
import { campo, el, supabase as criar, traduzir } from '../comum'
import responsavel from '../responsavel.json'

const supabase = criar()
const caixa = document.getElementById('caixa')!
const tela = (...filhos: Node[]) => caixa.replaceChildren(el('h1', '⚔ LifeGaming'), ...filhos)

function explicacao() {
  const ul = el('ul')
  for (const t of [
    'Sua conta (e-mail e senha) e o herói.',
    'Tarefas, hábitos, agenda, lembretes, notas, listas e contas do Financeiro.',
    'Dados de saúde: humor, sono, água, remédios e doses, medidas do corpo.',
    'Parcerias, links públicos da agenda e acessos dados a IAs (como o Claude).',
  ]) ul.append(el('li', t))
  return [
    el('p', 'Isto apaga para sempre, na hora, a conta e tudo o que está nela:'),
    ul,
    el('p', 'Não guardamos cópia. Quem divide coisas com você deixa de ver o que era seu. Não dá para desfazer.', 'miudo'),
  ]
}

function entrar() {
  const form = el('form')
  const email = campo('email', 'E-mail', 'email')
  const senha = campo('password', 'Senha', 'current-password')
  const botao = el('button', 'Entrar para excluir', 'botao')
  const erro = el('p', '', 'erro')
  form.append(email, senha, botao, erro)
  form.onsubmit = async (ev) => {
    ev.preventDefault()
    botao.disabled = true; erro.textContent = ''
    const { error } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: senha.value })
    botao.disabled = false
    if (error) { erro.textContent = 'Não deu: ' + traduzir(error.message); return }
    confirmar(email.value.trim())
  }
  const semSenha = el('p', `Não lembra a senha? Use "Esqueci minha senha" no app ou escreva para ${responsavel.email} pedindo a exclusão (a partir do e-mail da conta).`, 'miudo')
  tela(...explicacao(), form, semSenha)
  email.focus()
}

function confirmar(email: string) {
  const form = el('form')
  const texto = campo('text', 'Digite EXCLUIR', 'off')
  const botao = el('button', 'Excluir tudo para sempre', 'botao perigo')
  const voltar = el('button', 'Cancelar', 'link'); voltar.type = 'button'
  const erro = el('p', '', 'erro')
  form.append(texto, botao, voltar, erro)
  voltar.onclick = async () => { await supabase.auth.signOut({ scope: 'local' }); entrar() }
  form.onsubmit = async (ev) => {
    ev.preventDefault()
    erro.textContent = ''
    if (texto.value.trim().toUpperCase() !== 'EXCLUIR') { erro.textContent = 'Digite EXCLUIR para confirmar.'; return }
    botao.disabled = true
    const { error } = await supabase.rpc('excluir_minha_conta', { p_confirmacao: 'EXCLUIR' })
    if (error) { botao.disabled = false; erro.textContent = 'Não deu: ' + traduzir(error.message); return }
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
    tela(el('p', 'Conta excluída. Todos os dados foram apagados. Se o app estiver instalado, pode desinstalar.', 'ok'))
  }
  tela(el('p', `Conta: ${email}`), ...explicacao(), form)
  texto.focus()
}

entrar()
