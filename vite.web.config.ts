import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Versão web do app (para abrir no navegador, inclusive no iPhone), publicada no GitHub Pages
// junto com a página de login das IAs: https://lucascf19.github.io/Lifegamifing/app/
// O app Android (Capacitor) continua em vite.config.ts. Lembretes, push, widget e vibração
// só existem no app instalado: no navegador essas partes ficam desligadas (Capacitor.isNativePlatform()).
export default defineConfig({
  plugins: [react()],
  base: '/Lifegamifing/app/',
  publicDir: 'web-publico', // ícone da tela de início do iPhone (fica fora do APK)
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
  },
})
