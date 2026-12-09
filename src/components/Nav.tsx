import { px } from '../lib/dates'

export type Aba = 'inicio' | 'agenda' | 'missoes' | 'alquimia' | 'perfil'

const ITENS: { id: Aba; icone: string; nome: string }[] = [
  { id: 'inicio', icone: '♥', nome: 'Início' },
  { id: 'agenda', icone: '◷', nome: 'Agenda' },
  { id: 'missoes', icone: '⚔', nome: 'Missões' },
  { id: 'alquimia', icone: '⚗', nome: 'Saúde' },
  { id: 'perfil', icone: '★', nome: 'Perfil' },
]

export function Nav({ aba, mudar }: { aba: Aba; mudar: (a: Aba) => void }) {
  return (
    <nav className="nav">
      {ITENS.map((i) => (
        <button key={i.id} className={`nav-item ${aba === i.id ? 'ativo' : ''}`} onClick={() => mudar(i.id)}>
          <span className="nav-icone">{i.icone}</span>
          <span className="nav-nome">{px(i.nome)}</span>
        </button>
      ))}
    </nav>
  )
}
