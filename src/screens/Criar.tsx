import { useState } from 'react'
import { useStore } from '../lib/store'
import { Caixa } from '../components/ui'
import { NIVEIS_AJUDA, desligadasDoNivel } from '../lib/ajuda'
import type { NivelAjuda } from '../lib/types'

export function Criar() {
  const { criarHeroi } = useStore()
  const [nome, setNome] = useState('')
  const [ajuda, setAjuda] = useState<NivelAjuda>('moderado')
  const [ocupado, setOcupado] = useState(false)

  async function criar() {
    if (!nome.trim()) return
    setOcupado(true)
    try { await criarHeroi(nome.trim(), 'aventureiro', { ajuda, desligadas: desligadasDoNivel(ajuda) }) } finally { setOcupado(false) }
  }

  return (
    <div className="tela-criar">
      <Caixa>
        <p className="dialogo">Olá! Bem-vindo ao mundo da sua própria vida. Primeiro, como devo te chamar? (A sua classe você descobre logo depois, num teste rápido.)</p>
      </Caixa>
      <Caixa titulo="SEU NOME">
        <input className="input-grande" maxLength={24} placeholder="Nome do herói" value={nome} onChange={(e) => setNome(e.target.value)} />
      </Caixa>
      <Caixa titulo="QUANTA AJUDA VOCÊ QUER?">
        <p className="sub-claro" style={{ marginTop: 0 }}>Com o TDAH, cada um precisa de um tanto. Dá para mudar depois em Herói › Ajustes.</p>
        <div className="opcoes-adiar">
          {NIVEIS_AJUDA.map((n) => (
            <button key={n.id} type="button" className={`pilula ${ajuda === n.id ? 'on' : ''}`} onClick={() => setAjuda(n.id)}>{n.nome}</button>
          ))}
        </div>
        <p className="sub-claro">{NIVEIS_AJUDA.find((n) => n.id === ajuda)!.desc}</p>
      </Caixa>
      <button className="btn btn-principal" disabled={!nome.trim() || ocupado} onClick={criar}>
        ▶ COMEÇAR JORNADA
      </button>
    </div>
  )
}
