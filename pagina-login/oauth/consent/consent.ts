// Página onde a pessoa autoriza uma IA (Claude, Gemini…) a usar o LifeGaming dela.
// O Supabase Auth manda para cá com ?authorization_id=…; aqui a pessoa entra (se
// ainda não entrou neste navegador) e aperta Permitir ou Negar.
import { createClient } from '@supabase/supabase-js'
import { ANON, URL } from '../../../src/lib/projeto'
import '../../estilo.css'

const supabase = createClient(URL, ANON, { auth: { persistSession: true, detectSessionInUrl: false } })
const caixa = document.getElementById('caixa')!
const id = new URLSearchParams(location.search).get('authorization_id')

/** Cria um elemento com texto (sempre como texto, nunca como HTML). */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, texto?: string, classe?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (texto) e.textContent = texto
  if (classe) e.className = classe
  return e
}

function tela(...filhos: Node[]) {
  caixa.replaceChildren(el('h1', '⚔ LifeGaming'), ...filhos)
}

function aviso(texto: string, classe = 'erro') {
  tela(el('p', texto, classe))
}

function ir(url: string) {
  tela(el('p', 'Pronto! Voltando para a IA…', 'ok'))
  location.assign(url)
}

async function login() {
  const form = el('form')
  const email = el('input'); email.type = 'email'; email.required = true; email.autocomplete = 'email'; email.placeholder = 'E-mail'
  const senha = el('input'); senha.type = 'password'; senha.required = true; senha.autocomplete = 'current-password'; senha.placeholder = 'Senha'
  const botao = el('button', 'Entrar', 'botao')
  const erro = el('p', '', 'erro')
  form.append(email, senha, botao, erro)
  form.onsubmit = async (ev) => {
    ev.preventDefault()
    botao.disabled = true; erro.textContent = ''
    const { error } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: senha.value })
    botao.disabled = false
    if (error) { erro.textContent = 'Não deu: ' + traduzir(error.message); return }
    await detalhes()
  }
  tela(el('p', 'Entre com a mesma conta do app LifeGaming.'), form)
  email.focus()
}

function traduzir(msg: string) {
  if (/invalid login credentials/i.test(msg)) return 'e-mail ou senha errados.'
  if (/email not confirmed/i.test(msg)) return 'confirme o e-mail antes.'
  return msg
}

async function detalhes() {
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id!)
  if (error) return aviso('Não achei esse pedido de acesso (ele vale só 10 minutos). Volte para a IA e tente conectar de novo.')
  if ('redirect_url' in data) return ir(data.redirect_url) // já tinha autorizado antes

  const nome = data.client?.name?.trim() || 'Uma IA'
  const lista = el('ul')
  for (const t of [
    'Ver e criar tarefas, hábitos, eventos, lembretes, notas e contas do Financeiro',
    'Ver e registrar dados de saúde: humor, sono, água, remédios e doses, medidas do corpo',
    'Marcar itens como feitos (ganhando o XP de sempre)',
    'Não pode excluir sua conta nem mudar sua senha',
  ]) lista.append(el('li', t))

  const permitir = el('button', 'Permitir', 'botao')
  const negar = el('button', 'Negar', 'botao secundario')
  const sair = el('button', `Não é ${data.user.email}? Sair`, 'link')
  const decidir = async (aprovar: boolean) => {
    permitir.disabled = negar.disabled = true
    const r = aprovar
      ? await supabase.auth.oauth.approveAuthorization(id!)
      : await supabase.auth.oauth.denyAuthorization(id!)
    if (r.error) { permitir.disabled = negar.disabled = false; return aviso('Não deu: ' + r.error.message) }
    ir(r.data.redirect_url)
  }
  permitir.onclick = () => decidir(true)
  negar.onclick = () => decidir(false)
  sair.onclick = async () => { await supabase.auth.signOut(); await login() }

  const quem = el('p'); quem.append(el('strong', nome), ' quer usar o seu LifeGaming:')
  const botoes = el('div', '', 'botoes'); botoes.append(negar, permitir)
  tela(
    quem, lista,
    el('p', 'Só permita se foi você quem pediu para conectar agora.', 'miudo'),
    botoes, sair,
  )
}

async function iniciar() {
  if (!id) return aviso('Esta página só funciona quando aberta por uma IA (falta o authorization_id).')
  const { data } = await supabase.auth.getSession()
  if (data.session) await detalhes()
  else await login()
}

iniciar().catch((e) => aviso('Algo deu errado: ' + (e as Error).message))
