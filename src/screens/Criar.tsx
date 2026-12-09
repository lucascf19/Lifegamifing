import { useState } from 'react'
import { useStore } from '../lib/store'
import { CLASSES } from '../lib/game'
import { Caixa } from '../components/ui'
import { Sprite } from '../components/Sprite'

export function Criar() {
  const { criarHeroi } = useStore()
  const [nome, setNome] = useState('')
  const [classe, setClasse] = useState<string>('explorador')
  const [ocupado, setOcupado] = useState(false)

  async function criar() {
    if (!nome.trim()) return
    setOcupado(true)
    try { await criarHeroi(nome.trim(), classe) } finally { setOcupado(false) }
  }

  return (
    <div className="tela-criar">
      <Caixa>
        <p className="dialogo">Olá! Bem-vindo ao mundo da sua própria vida. Primeiro, como devo te chamar?</p>
      </Caixa>
      <Caixa titulo="SEU NOME">
        <input className="input-grande" maxLength={24} placeholder="Nome do herói" value={nome} onChange={(e) => setNome(e.target.value)} />
      </Caixa>
      <Caixa titulo="ESCOLHA SUA CLASSE">
        <div className="classes">
          {CLASSES.map((c) => (
            <button key={c.id} className={`classe ${classe === c.id ? 'escolhida' : ''}`} onClick={() => setClasse(c.id)}>
              <Sprite classe={c.id} tamanho={64} pulando={classe === c.id} />
              <strong>{c.nome}</strong>
              <small>{c.desc}</small>
            </button>
          ))}
        </div>
      </Caixa>
      <button className="btn btn-principal" disabled={!nome.trim() || ocupado} onClick={criar}>
        ▶ COMEÇAR JORNADA
      </button>
    </div>
  )
}
