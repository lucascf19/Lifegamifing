import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { supabase } from './supabase'
import { nativo } from './ponte'

// Endereço para onde o Google (via Supabase) devolve a pessoa depois do login.
// Precisa estar em Supabase > Authentication > URL Configuration > Redirect URLs.
// No celular é um link do próprio app (intent-filter no AndroidManifest.xml).
export const RETORNO_APP = 'com.lifegaming.app://login-callback'

/** Abre a escolha de conta do Google. No celular abre o navegador do sistema (o Google não deixa logar dentro de WebView). */
export async function entrarComGoogle(): Promise<string | null> {
  const redirectTo = nativo ? RETORNO_APP : window.location.origin + window.location.pathname
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: nativo, queryParams: { prompt: 'select_account' } },
  })
  if (error) return error.message
  if (nativo && data.url) await Browser.open({ url: data.url, presentationStyle: 'popover' })
  return null
}

/** Lê os tokens que o Supabase manda de volta (#access_token=...&refresh_token=...) e abre a sessão. */
async function concluirRetorno(url: string): Promise<boolean> {
  const i = url.indexOf('#')
  const q = url.indexOf('?')
  const parametros = new URLSearchParams(i >= 0 ? url.slice(i + 1) : q >= 0 ? url.slice(q + 1) : '')
  const access_token = parametros.get('access_token')
  const refresh_token = parametros.get('refresh_token')
  if (!access_token || !refresh_token) {
    const erro = parametros.get('error_description')
    if (erro) console.warn('Login Google:', erro)
    return false
  }
  const { error } = await supabase.auth.setSession({ access_token, refresh_token })
  if (error) console.warn('Login Google:', error.message)
  return !error
}

/** Chamar uma vez na abertura do app: trata a volta do Google (celular e web). */
export function ouvirRetornoGoogle() {
  if (!nativo) {
    if (/access_token=|error_description=/.test(window.location.hash)) {
      const url = window.location.href
      // Tira os tokens da barra de endereço antes de qualquer coisa.
      history.replaceState(null, '', window.location.pathname + window.location.search)
      void concluirRetorno(url)
    }
    return () => {}
  }
  const tratar = (url?: string) => {
    if (!url || !url.startsWith(RETORNO_APP)) return
    void Browser.close().catch(() => {})
    void concluirRetorno(url)
  }
  void CapApp.getLaunchUrl().then((r) => tratar(r?.url)).catch(() => {})
  const ouvinte = CapApp.addListener('appUrlOpen', (e) => tratar(e.url))
  return () => { void ouvinte.then((o) => o.remove()) }
}
