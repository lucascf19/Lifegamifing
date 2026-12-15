export type Aba = 'inicio' | 'calendario' | 'tarefas' | 'notas' | 'financeiro' | 'heroi'

const ITENS: { id: Aba; icone: string; nome: string }[] = [
  { id: 'inicio', icone: '🏠', nome: 'Início' },
  { id: 'calendario', icone: '📅', nome: 'Calendário' },
  { id: 'tarefas', icone: '📜', nome: 'Tarefas' },
  { id: 'notas', icone: '📝', nome: 'Notas' },
  { id: 'financeiro', icone: '💰', nome: 'Financeiro' },
  { id: 'heroi', icone: '🧙', nome: 'Herói' },
]

export function Nav({ aba, mudar }: { aba: Aba; mudar: (a: Aba) => void }) {
  return (
    <nav className="nav">
      {ITENS.map((i) => (
        <button key={i.id} className={`nav-item ${aba === i.id ? 'ativo' : ''}`} onClick={() => mudar(i.id)} aria-current={aba === i.id ? 'page' : undefined}>
          <span className="nav-icone">{i.icone}</span>
          <span className="nav-nome">{i.nome}</span>
        </button>
      ))}
    </nav>
  )
}
