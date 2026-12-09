export type Energia = 'hp' | 'mp'
export type TipoMissao = 'rotina' | 'jornada'

export interface Heroi {
  user_id: string
  nome: string
  classe: string
  meta_agua_ml: number
  /** 0 = sem lembrete; senão, a cada N horas */
  agua_lembrete_h: number
  agua_inicio: string
  agua_fim: string
  altura_cm: number | null
  config: Config
  created_at: string
}

/** Rotinas fixas do app (cada uma pode ser ligada/desligada). */
export type RotinaFixa = 'agua' | 'refeicao' | 'remedios' | 'movimento' | 'casa' | 'sono' | 'higiene' | 'foco'

export interface Config {
  desligadas?: RotinaFixa[]
  refeicoes?: { cafe: string; almoco: string; jantar: string }
  lembrar_refeicoes?: boolean
  dormir?: string
  lembrar_dormir?: boolean
  meta_sono_h?: number
  meta_foco_min?: number
  /** Copo padrão de água (ml) dos botões rápidos */
  copo_ml?: number
  /** Para quando vai a tarefa ao tocar "Adiar" na notificação */
  adiar_para?: '1h' | 'amanha' | 'segunda' | 'sabado' | 'livre' | 'perguntar'
}

export type TipoRegistro = 'refeicao' | 'higiene' | 'sono' | 'movimento' | 'casa' | 'foco'

export interface Registro {
  id: string
  dia: string
  tipo: TipoRegistro
  item: string | null
  minutos: number | null
  inicio: string | null
  fim: string | null
  xp: number
  hp: number
  mp: number
  created_at: string
}

export type Prazo = 'curto' | 'medio' | 'longo'

/** Repetição: null = não repete; 'dias' usa repete_dias (0 = dom … 6 = sáb). */
export type Repete = 'semanal' | 'quinzenal' | 'mensal' | 'dias' | null

export interface Tarefa {
  id: string
  titulo: string
  prazo: Prazo
  prioridade: 1 | 2 | 3
  data_limite: string | null
  energia: Energia
  notas: string | null
  /** "HH:MM:SS" — com data_limite, aparece na agenda */
  hora: string | null
  duracao_min: number | null
  repete: Repete
  repete_dias: number[]
  anterior: string | null
  concluida_em: string | null
  xp: number
  hp: number
  mp: number
  created_at: string
}

export type Sentimento = 'feliz' | 'calmo' | 'focado' | 'neutro' | 'cansado' | 'ansioso' | 'triste' | 'irritado'
export type OrigemHumor = 'diario' | 'tarefa' | 'habito' | 'compromisso' | 'foco'

export interface Humor {
  id: string
  dia: string
  sentimento: Sentimento
  origem: OrigemHumor
  referencia: string | null
  created_at: string
}

export interface Medida {
  id: string
  dia: string
  peso: number | null
  gordura: number | null
  massa_magra: number | null
  cintura: number | null
  xp: number
  created_at: string
}

export interface AgendaLink {
  token: string
  esconder_titulos: boolean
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
  /** Exceções "só naquele dia" (carregadas à parte e anexadas pelo store). */
  excecoes?: MissaoExcecao[]
}

/** Rotina pulada (novo_dia null) ou movida só uma vez. */
export interface MissaoExcecao {
  id: string
  missao_id: string
  dia: string
  novo_dia: string | null
  novo_horario: string | null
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
  repete: Repete
  repete_dias: number[]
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

export interface Remedio {
  id: string
  user_id: string
  nome: string
  dose: string | null
  energia: Energia
  /** "HH:MM:SS" */
  horarios: string[]
  estoque: number | null
  estoque_alerta: number
  /** Quanto tinha na última reposição (100% da barra) */
  estoque_cheio: number | null
  tarefa_compra: string | null
  /** Comprimidos por caixa (para repor por caixas e mostrar a barra) */
  unidades_caixa: number | null
  ativo: boolean
  created_at: string
}

export interface Dose {
  id: string
  remedio_id: string
  dia: string
  horario: string
  tomado_em: string
  pulada: boolean
  xp: number
  hp: number
  mp: number
}

export interface Agua {
  id: string
  dia: string
  ml: number
  xp: number
  hp: number
  created_at: string
}

/** Qualquer coisa que dá pontos (missão, compromisso, dose, água). */
export interface Ponto {
  dia: string
  xp: number
  hp: number
  mp: number
}
