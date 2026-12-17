import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

// Política de privacidade e termos também no domínio do app web (app-gamificacao.vercel.app/privacidade/),
// porque o Google exige a política no mesmo domínio verificado da tela "Entrar com Google".
// A fonte é a mesma do site do GitHub Pages (pagina-login/); aqui sai uma cópia com o CSS embutido.
const SITE = 'https://lucascf19.github.io/Lifegamifing/'
function paginasLegais(): Plugin {
  const dir = resolve(__dirname, 'pagina-login')
  const resp = JSON.parse(readFileSync(resolve(dir, 'responsavel.json'), 'utf8')) as Record<string, string>
  const css = readFileSync(resolve(dir, 'estilo.css'), 'utf8').replace(/^@import.*$/gm, '')
  return {
    name: 'paginas-legais',
    generateBundle() {
      for (const nome of ['privacidade', 'termos']) {
        const html = readFileSync(resolve(dir, nome, 'index.html'), 'utf8')
          .replace('<link rel="stylesheet" href="../estilo.css" />', `<style>${css}</style>`)
          .replaceAll('href="../', `href="${SITE}`)
          .replaceAll('__NOME__', resp.nome)
          .replaceAll('__EMAIL_PROVEDOR__', resp.email_provedor)
          .replaceAll('__EMAIL__', resp.email)
          .replaceAll('__ATUALIZADO__', resp.atualizado)
        this.emitFile({ type: 'asset', fileName: `${nome}/index.html`, source: html })
      }
    },
  }
}

// base './' é necessário para o Capacitor (arquivos locais no Android)
export default defineConfig({
  plugins: [react(), paginasLegais()],
  base: './',
  build: {
    rollupOptions: {
      // Página de "criar senha nova" também no domínio do app web (ver redefinir-senha/index.html).
      input: { main: resolve(__dirname, 'index.html'), redefinir: resolve(__dirname, 'redefinir-senha/index.html') },
    },
  },
  server: { host: true, port: 5173 },
})
