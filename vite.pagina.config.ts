import { defineConfig } from 'vite'
import { copyFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Página de login das IAs, publicada no GitHub Pages (https://lucascf19.github.io/Lifegamifing/).
// Separada do app: o app (Capacitor) continua em vite.config.ts.
export default defineConfig({
  plugins: [{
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
      },
    },
  },
})
