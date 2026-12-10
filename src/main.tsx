import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource/press-start-2p/400.css'
import '@fontsource/nunito/400.css'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import '@fontsource/fredoka/500.css'
import '@fontsource/fredoka/600.css'
import './tema/escuro.css'
import './tema/claro.css'
import './styles.css'
import { App } from './App'
import { aplicarTema, temaGuardado } from './tema/tema'

// Aplica o tema antes de desenhar a primeira tela (sem piscar o tema errado).
aplicarTema(temaGuardado())

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
