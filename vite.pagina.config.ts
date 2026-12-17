import { defineConfig } from 'vite'
import { copyFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Site público (privacidade, termos, excluir conta, nova senha e login das IAs), publicado no GitHub Pages (https://lucascf19.github.io/Lifegamifing/).
// Separada do app: o app (Capacitor) continua em vite.config.ts.
// Nome e contato do responsável pelos dados (LGPD): um lugar só, usado em todas as páginas.
const responsavel = JSON.parse(readFileSync(resolve(__dirname, 'pagina-login/responsavel.json'), 'utf8')) as Record<string, string>

export default defineConfig({
  plugins: [{
    name: 'responsavel',
    transformIndexHtml: (html) => html
      .replaceAll('__NOME__', responsavel.nome)
      .replaceAll('__EMAIL_PROVEDOR__', responsavel.email_provedor)
      .replaceAll('__EMAIL__', responsavel.email)
      .replaceAll('__ATUALIZADO__', responsavel.atualizado),
  }, {
    // O Supabase manda para "…/oauth/consent?authorization_id=…" (sem barra no fim).
    // O GitHub Pages serve "consent.html" nesse endereço; a cópia em consent/index.html cobre o com barra.
    name: 'consent-sem-barra',
    closeBundle() {
      copyFileSync(resolve(__dirname, 'dist-pages/oauth/consent/index.html'), resolve(__dirname, 'dist-pages/oauth/consent.html'))
    },
  }],
  root: resolve(__dirname, 'pagina-login'),
  base: '/Lifegamifing/',
  envDir: __dirname,
  build: {
    outDir: resolve(__dirname, 'dist-pages'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        inicio: resolve(__dirname, 'pagina-login/index.html'),
        consent: resolve(__dirname, 'pagina-login/oauth/consent/index.html'),
        privacidade: resolve(__dirname, 'pagina-login/privacidade/index.html'),
        termos: resolve(__dirname, 'pagina-login/termos/index.html'),
        excluir: resolve(__dirname, 'pagina-login/excluir-conta/index.html'),
        redefinir: resolve(__dirname, 'pagina-login/redefinir-senha/index.html'),
      },
    },
  },
})
