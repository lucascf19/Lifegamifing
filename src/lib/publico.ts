// Endereço da versão web (para o link público da agenda).
// No app instalado não existe "endereço", então usamos o site publicado.
export const SITE = (import.meta.env.VITE_PUBLIC_URL as string | undefined)
  || (location.protocol.startsWith('http') && !/^(localhost|127\.|192\.168\.)/.test(location.hostname) ? location.origin + location.pathname.replace(/\/(index\.html)?$/, '') : 'https://app-gamificacao.vercel.app')

export const linkAgenda = (token: string) => `${SITE}/#/agenda/${token}`

export function tokenDaUrl(): string | null {
  const m = location.hash.match(/^#\/agenda\/([0-9a-f-]{36})$/i)
  return m ? m[1] : null
}
