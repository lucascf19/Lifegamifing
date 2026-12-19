export type Energia = 'hp' | 'mp'
import type { Alvo, NivelAjuda, Peso } from './motor'
import type { TipoTarefa } from './tipos'
import type { Perfil } from './classes'
export type { Alvo, NivelAjuda, Peso }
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
export type RotinaFixa = 'agua' | 'refeicao' | 'remedios' | 'sono' | 'higiene'

export interface Config {
  desligadas?: RotinaFixa[]
  refeicoes?: { cafe: string; almoco: string; jantar: string }
  lembrar_refeicoes?: boolean
  dormir?: string
  lembrar_dormir?: boolean
  meta_sono_h?: number
  /** Copo padrão de água (ml) dos botões rápidos */
  copo_ml?: number
  /** Para quando vai a tarefa ao tocar "Adiar" na notificação */
  adiar_para?: '1h' | 'amanha' | 'segunda' | 'sabado' | 'livre' | 'perguntar'
  /** v5: intensidade dos lembretes e alertas (não mexe no cálculo) */
  ajuda?: NivelAjuda
  /** Modo RPG ligado a partir desta data (nome antigo da chave: motor v5); antes, os pontos já gravados */
  motor_v5_desde?: string
  /** Marco interno (não aparece na tela): XP no dia em que o motor v6 começou, para comparar quando houver níveis. */
  xp_marco?: { dia: string; xp: number }
  /** v6 etapa 3: palavras que a pessoa corrigiu (palavra sem acento → tipo). */
  tipo_palavras?: Record<string, TipoTarefa>
  /** v6 etapa 4: quantas vezes cada item já foi perguntado e quantas perguntas hoje. */
  aprendizado?: { n: Record<string, number>; dia: string; hoje: number }
  /** v6 etapa 4: quanto cada rotina fixa recarrega (refeição: cafe/almoco/jantar; higiene: banho…), aprendido. */
  recarga?: Record<string, number>
  /** v6 etapa 5: resultado do mini teste de classe. */
  perfil?: Perfil
  /** v6 etapa 6: Health Connect (só Android). */
  saude?: { ligado: boolean; meta_passos?: number }
  /** Itens cujo gasto foi preenchido pela sugestão do app: na 1ª conclusão, a janela pede confirmação (chaveItem). */
  gasto_sugerido?: string[]
  /** Quando o app preencheu os gastos que estavam em 0 (uma vez só). */
  gasto_preenchido_em?: string
  /** Máscara visual (só aparência) */
  tema?: 'escuro' | 'claro' | 'alien'
  /** Personagem escolhido para cada tema (id do desenho) */
  personagem?: { escuro?: string; claro?: string; alien?: string }
  /** Cores trocadas de cada personagem que aceita (skin), por id: { camiseta, calca, pele, cabelo } em #rrggbb */
  cores_personagem?: Record<string, Partial<Record<'camiseta' | 'calca' | 'pele' | 'cabelo', string>>>
}

export type TipoRegistro = 'refeicao' | 'higiene' | 'sono'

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
  /** v21 (sono): 0 Péssimo … 4 Ótimo; null = registro sem check-in */
  qualidade?: number | null
  corpo_cansado?: boolean
  cabeca_cansada?: boolean
  /** v22: "não vou comer" (refeição). Não dá XP nem HP. */
  pulada?: boolean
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
  energia: Alvo
  /** v5: 1 Leve · 2 Moderado · 3 Alto · 4 Crítico */
  peso: Peso
  /** v21: pontos de energia que a pessoa diz que isso gasta (0 = não gasta) */
  gasto?: number
  /** v23: tipo da atividade (Autocuidado/Descanso recuperam o valor do gasto) */
  categoria?: TipoTarefa | null
  /** v24: null = automático (pelo tipo); true = recupera; false = gasta */
  recupera?: boolean | null
  tolerancia_min: number
  /** v5: quando foi feita, se diferente de concluida_em ("esqueci de marcar") */
  feito_em: string | null
  /** v6: pasta da tarefa (uma por tarefa) */
  etiqueta_id?: string | null
  notas: string | null
  /** "HH:MM:SS" — com data_limite, aparece na agenda */
  hora: string | null
  duracao_min: number | null
  repete: Repete
  repete_dias: number[]
  anterior: string | null
  /** v11: ordem manual dentro do mesmo dia (null = depois das ordenadas) */
  ordem?: number | null
  /** v16: cronômetro regressivo opcional (usa duracao_min). Só lembrete. */
  cronometro?: boolean
  /** v16: passo a passo (vem de tarefa_passos, montado pelo app; vazio = tarefa simples) */
  passos?: TarefaPasso[]
  /** v18: nota ligada (minha ou compartilhada comigo pela parceria) */
  nota_id?: string | null
  concluida_em: string | null
  xp: number
  hp: number
  mp: number
  created_at: string
}

/** v16: um passo da tarefa. O XP da tarefa é a soma dos pesos dos passos. */
export interface TarefaPasso {
  id: string
  tarefa_id: string
  ordem: number
  titulo: string
  peso: Peso
  /** Alarme relativo: minutos depois de concluir o passo anterior. */
  intervalo_min: number | null
  /** Mostra a contagem regressiva até o alarme deste passo. Só lembrete. */
  cronometro: boolean
  feito_em: string | null
}

/** Passo como sai do formulário (sem id = novo). */
export type PassoRascunho = Pick<TarefaPasso, 'titulo' | 'peso' | 'intervalo_min' | 'cronometro'> & { id?: string }

export type Sentimento = 'feliz' | 'calmo' | 'focado' | 'neutro' | 'cansado' | 'ansioso' | 'triste' | 'irritado'
export type OrigemHumor = 'diario' | 'tarefa' | 'habito' | 'compromisso'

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

/** v6: pasta de tarefas */
export interface Etiqueta {
  id: string
  nome: string
  cor: string
  ordem: number
}

/** v6: agenda do casal (uma parceria por conta) */
export interface Parceria {
  id: string
  status: 'pendente' | 'aceita'
  eu_convidei: boolean
  outro_id: string
  outro_nome: string
}

export interface AgendaLink {
  token: string
  esconder_titulos: boolean
  /** v17: o que o link mostra (sem a migração, vem undefined = só eventos) */
  opcoes?: Partial<import('./fotoDia').OpcoesLink> | null
}

export interface Missao {
  id: string
  user_id: string
  titulo: string
  tipo: TipoMissao
  energia: Alvo
  /** v4: ainda gravada para o app antigo; o motor v5 usa `peso` */
  dificuldade: 1 | 2 | 3
  /** v5 */
  peso: Peso
  /** v21: pontos de energia que a pessoa diz que isso gasta (0 = não gasta) */
  gasto?: number
  /** v23: tipo da atividade (Autocuidado/Descanso recuperam o valor do gasto) */
  categoria?: TipoTarefa | null
  /** v24: null = automático (pelo tipo); true = recupera; false = gasta */
  recupera?: boolean | null
  tolerancia_min: number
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
  /** v5: regras por data (carregadas à parte). */
  regras?: MissaoRegra[]
}

/** v5: regra que valia para a missão a partir de um dia (histórico, não se reescreve). */
export interface MissaoRegra {
  missao_id: string
  vale_desde: string
  energia: Alvo
  peso: Peso
  horario: string | null
  tolerancia_min: number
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
  /** v21: o que cansa e quanto (vale para o dono do evento) */
  energia?: Alvo
  gasto?: number
  /** v24: true = o evento recupera em vez de gastar */
  recupera?: boolean | null
  created_at: string
}

/** v8: só para lembrar (aniversários etc.). Sem caixinha, sem pontos, sem notificação. */
export type RepeteLembrete = 'anual' | 'mensal' | 'semanal' | null
export interface Lembrete {
  id: string
  user_id: string
  titulo: string
  dia: string
  hora: string | null
  repete: RepeteLembrete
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
  /** v5: quando foi feita de verdade; null = na hora em que marcou (created_at) */
  feito_em: string | null
}

export interface Recompensa {
  id: string
  user_id: string
  semana: string
  titulo: string
  meta_xp: number
  resgatada_em: string | null
}

export type PeriodoRecompensa = 'semana' | 'mes'

/** Recompensa v10: degrau da semana (nivel 1–3, meta_xp) ou do mês (nivel 1–4 = semanas boas). */
export interface MetaRecompensa {
  id: string
  user_id: string
  periodo: PeriodoRecompensa
  /** Segunda-feira (semana) ou dia 1 (mês). */
  inicio: string
  nivel: number
  titulo: string
  meta_xp: number | null
  resgatada_em: string | null
}

/** Bloco de ideias de recompensa. */
export interface IdeiaRecompensa {
  id: string
  titulo: string
  created_at: string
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

// ===== v12: Financeiro (contas fixas mensais) =====
export interface ContaTipo {
  id: string
  /** dono do tipo (o parceiro vê os tipos das contas compartilhadas, mas não mexe) */
  user_id: string
  nome: string
  ordem: number
}

export interface Conta {
  id: string
  user_id: string
  tipo_id: string | null
  nome: string
  /** 1–31; em mês curto vale o último dia */
  dia_vencimento: number
  valor_padrao: number | null
  ativa: boolean
  /** primeiro mês (YYYY-MM-01) */
  mes_inicio: string
  /** último mês (YYYY-MM-01) ou null = continua */
  mes_fim: string | null
  notas: string | null
  /** v13: compartilhada com a parceria (os dois veem e editam; só o dono apaga) */
  compartilhada: boolean
  /** v27: quem paga de costume (null = quem cadastrou). Só a parceria, e só em conta compartilhada. */
  responsavel?: string | null
  created_at: string
}

/** v13: quanto cada pessoa paga/pagou de um mês (Lucas 1000 + Irene 1500). */
export interface ContaParte {
  id: string
  conta_mes_id: string
  pessoa: string
  valor: number | null
  pago_em: string | null
}

export interface ContaMes {
  id: string
  user_id: string
  conta_id: string
  /** mês de referência (YYYY-MM-01) */
  competencia: string
  /** dia cadastrado naquele mês, sem ajuste de dia útil */
  vencimento_original: string
  /** data corrigida à mão só neste mês */
  vencimento_manual: string | null
  valor: number | null
  pago_em: string | null
  pago_por: string | null
}

/** v18: nota (estilo Keep). `tipo` lista = itens com checkbox; texto = texto livre. */
export interface Nota {
  id: string
  user_id: string
  tipo: 'texto' | 'lista'
  titulo: string
  texto: string
  cor: string | null
  fixada: boolean
  arquivada: boolean
  /** Compartilhada com a parceria: os dois editam; só o dono apaga e desliga. */
  compartilhada: boolean
  created_at: string
  updated_at: string
  /** Montado pelo app a partir de nota_itens (só nas listas). */
  itens: NotaItem[]
}

export interface NotaItem {
  id: string
  nota_id: string
  texto: string
  feito: boolean
  ordem: number
}
