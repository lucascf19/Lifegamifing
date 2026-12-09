export type Energia = 'hp' | 'mp'
export type TipoMissao = 'rotina' | 'jornada'

export interface Heroi {
  user_id: string
  nome: string
  classe: string
  created_at: string
}

export interface Missao {
  id: string
  user_id: string
  titulo: string
  tipo: TipoMissao
  energia: Energia
  dificuldade: 1 | 2 | 3
  /** Rotina: dias da semana (0 = domingo … 6 = sábado). Vazio = todo dia. */
  dias: number[]
  /** Rotina: horário "HH:MM:SS" opcional (vira lembrete diário). */
  horario: string | null
  /** Jornada: prazo opcional (YYYY-MM-DD). */
  prazo: string | null
  /** Jornada: quando foi concluída. */
  concluida_em: string | null
  arquivada: boolean
  created_at: string
}

export interface Compromisso {
  id: string
  user_id: string
  titulo: string
  inicio: string
  duracao_min: number
  lembrete_min: number
  local: string | null
  notas: string | null
  created_at: string
}

export interface Conclusao {
  id: string
  user_id: string
  missao_id: string | null
  compromisso_id: string | null
  dia: string
  xp: number
  hp: number
  mp: number
  created_at: string
}

export interface Recompensa {
  id: string
  user_id: string
  semana: string
  titulo: string
  meta_xp: number
  resgatada_em: string | null
}
