// ===== Modo RPG (motor v6): energia que se gasta, peso (importância), gasto, tolerância e escudo =====
//
// v6 (docs/motor-v6.md): HP/MP começam o dia cheios (conforme o sono) e DESCEM com o que cada item gasta.
// Atraso e falha tiram XP, não energia. Comer, beber água etc. recuperam.
//
// Regra central: nada aqui guarda saldo. Tudo é calculado a partir de FATOS
// (missões com suas regras, conclusões com horário, dias de escudo, ganhos já registrados).
// Desfazer um clique = apagar o fato → o motor recalcula e o estado volta sozinho.
//
// Funções puras: recebem dados + "agora" e devolvem resultados. Não leem relógio,
// banco ou tela, por isso dá para testar tudo (src/lib/motor.test.ts).

// ---------- Tipos ----------

/** Atributo alvo da missão. 'ambos' divide ganho e dano 50/50. */
export type Alvo = 'hp' | 'mp' | 'ambos'
/** 1 Leve · 2 Moderado · 3 Alto · 4 Crítico (não-negociável) */
export type Peso = 1 | 2 | 3 | 4
export type NivelAjuda = 'leve' | 'moderado' | 'intenso'

/** Regra de pontuação de uma missão (vale para qualquer missão criada do zero). */
export interface Regra {
  alvo: Alvo
  peso: Peso
  /** "HH:MM" ou "HH:MM:SS"; null = sem horário (o prazo é o fim do dia) */
  horario: string | null
  /** Minutos de tolerância depois do horário (ou depois do fim do dia, se não há horário). */
  tolerancia_min: number
  /** v6: pontos de energia que a pessoa diz que isso gasta (0 = não gasta). */
  gasto?: number
  /** v6 etapa 3: tipo Autocuidado/Descanso — o valor do gasto RECUPERA em vez de gastar. */
  recupera?: boolean
}

/** Uma missão num dia: a unidade que o motor avalia. */
export interface Ocorrencia {
  /** id estável: ex. `missao:<uuid>:2026-12-10` ou `tarefa:<uuid>` */
  id: string
  titulo: string
  /** dia a que a ocorrência pertence (YYYY-MM-DD, fuso do aparelho) */
  dia: string
  regra: Regra
  /** Quando foi FEITA (não quando foi marcada). null = não feita. */
  feitaEm: Date | null
  /** "Não vou fazer hoje" (missao_excecoes). Só livra de dano peso 1–3. */
  pulada: boolean
  /** Tarefa de longo prazo: ao concluir, liga o bônus de Jornada. */
  ligaBuff?: boolean
  /** Passo a passo: o ganho é a soma dos passos (só quando a tarefa inteira está feita)
   *  e cada passo atrasado ou não feito perde conforme o próprio peso. */
  passos?: PassoOcorrencia[]
}

export interface PassoOcorrencia {
  id: string
  titulo: string
  peso: Peso
  /** Quando o passo foi feito. null = não feito. */
  feitaEm: Date | null
}

/** Pontos que já vêm prontos de outras tabelas (água, doses, registros, compromissos). */
export interface GanhoPronto {
  id: string
  quando: Date
  dia: string
  xp: number
  hp: number
  mp: number
  /** Nome para o extrato (ex.: "Água 250 ml"). */
  titulo?: string
}

export type Status = 'no_prazo' | 'atrasada' | 'falhou' | 'pendente' | 'pulada'

export interface Avaliacao {
  ocorrencia: Ocorrencia
  status: Status
  limite: Date
  /** Minutos até estourar a tolerância (só para 'pendente'). */
  faltamMin: number | null
}

export type TipoLancamento = 'ganho' | 'atraso' | 'falha'

/** Uma linha do extrato de pontos. O estado do herói é a soma ordenada delas. */
export interface Lancamento {
  ref: string
  titulo: string
  tipo: TipoLancamento
  quando: Date
  dia: string
  alvo: Alvo
  peso: Peso | null
  xp: number
  hp: number
  mp: number
  /** O que mexeu no valor: 'buff', 'escudo-zera', 'escudo-metade' */
  mods: string[]
}

export interface EstadoDia {
  dia: string
  hp: number
  mp: number
  xp: number
  /** XP que conta para a Recompensa da Semana (no escudo também conta: só ganha, nunca perde). */
  xpRecompensa: number
  exausto: boolean
  escudo: boolean
  lancamentos: Lancamento[]
}

// ---------- Tabelas do jogo (um lugar só para ajustar) ----------

/** Começo do dia sem check-in do sono ("Ok"). Com check-in, vale o que o sono der (ver sono.ts). */
export const ENERGIA_BASE = 75
export const ENERGIA_MAX = 100
/** Abaixo disso, a barra está quase vazia: o app só avisa (nada é bloqueado). */
export const LIMIAR_EXAUSTAO = 30
export const BUFF_MULT = 1.25
export const BUFF_HORAS = 24

export const PESO_NOME: Record<Peso, string> = { 1: 'Leve', 2: 'Moderado', 3: 'Alto', 4: 'Crítico' }
export const XP_POR_PESO: Record<Peso, number> = { 1: 10, 2: 25, 3: 50, 4: 80 }
/** v5 (não usado no cálculo v6; fica para o texto antigo e testes). */
export const ENERGIA_POR_PESO: Record<Peso, number> = { 1: 10, 2: 15, 3: 25, 4: 30 }
/** v6: atalhos de "quanto gasta" nos formulários (a pessoa pode digitar outro valor). */
export const GASTOS_RAPIDOS = [0, 5, 10, 15, 20, 30] as const
/** v6: o dano vira perda de XP. Atraso ainda compensa: o ganho é maior que a perda. */
export const DANO_ATRASO: Record<Peso, number> = { 1: 3, 2: 6, 3: 10, 4: 15 }
export const DANO_FALHA: Record<Peso, number> = { 1: 5, 2: 10, 3: 20, 4: 35 }
/** Escudo = dia de folga "que nunca existiu": nenhuma perda, de nenhum peso. */
export const FATOR_ESCUDO: Record<Peso, number> = { 1: 0, 2: 0, 3: 0, 4: 0 }

export const REGRA_PADRAO: Regra = { alvo: 'mp', peso: 2, horario: null, tolerancia_min: 60, gasto: 0 }
export const gastoDe = (r: Regra): number => Math.max(0, r.gasto ?? 0)

// ---------- Datas (locais, sem depender de outros módulos) ----------

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDia = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const minutosDe = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0) }

/** Momento em que a tolerância estoura: dia + horário (ou 24:00) + tolerância. Pode cair no dia seguinte. */
export function limiteDe(dia: string, r: Regra): Date {
  const [y, m, d] = dia.split('-').map(Number)
  const min = (r.horario ? minutosDe(r.horario) : 24 * 60) + Math.max(0, r.tolerancia_min)
  return new Date(y, m - 1, d, 0, min) // o Date normaliza minutos > 1440
}

// ---------- Avaliação de uma ocorrência ----------

export function avaliar(o: Ocorrencia, agora: Date): Avaliacao {
  const limite = limiteDe(o.dia, o.regra)
  if (o.pulada && o.regra.peso < 4) return { ocorrencia: o, status: 'pulada', limite, faltamMin: null }
  if (o.feitaEm) {
    return { ocorrencia: o, status: o.feitaEm <= limite ? 'no_prazo' : 'atrasada', limite, faltamMin: null }
  }
  if (agora >= limite) return { ocorrencia: o, status: 'falhou', limite, faltamMin: null }
  return { ocorrencia: o, status: 'pendente', limite, faltamMin: Math.ceil((limite.getTime() - agora.getTime()) / 60000) }
}

/** Divide um valor entre HP e MP conforme o alvo. 'ambos' arredonda o HP para cima. */
export function dividir(alvo: Alvo, valor: number): { hp: number; mp: number } {
  if (alvo === 'hp') return { hp: valor, mp: 0 }
  if (alvo === 'mp') return { hp: 0, mp: valor }
  const hp = Math.ceil(valor / 2)
  return { hp, mp: valor - hp }
}

// ---------- Lançamentos (antes da simulação do dia) ----------

export interface Contexto {
  /** Dias com escudo ativo (YYYY-MM-DD). */
  escudos: ReadonlySet<string>
  /** Janelas de bônus de Jornada já conhecidas (início = conclusão da tarefa longa). */
  buffs?: ReadonlyArray<{ de: Date; ate: Date; origem: string }>
}

const dentroDoBuff = (quando: Date, ref: string, ctx: Contexto) =>
  (ctx.buffs ?? []).some((b) => b.origem !== ref && quando >= b.de && quando < b.ate)

/** Janelas de buff a partir das ocorrências que ligam o bônus (tarefa de longo prazo concluída). */
export function janelasDeBuff(ocorrencias: readonly Ocorrencia[]): { de: Date; ate: Date; origem: string }[] {
  return ocorrencias
    .filter((o) => o.ligaBuff && o.feitaEm)
    .map((o) => ({ de: o.feitaEm!, ate: new Date(o.feitaEm!.getTime() + BUFF_HORAS * 3600_000), origem: o.id }))
}

/** O passo vira uma "ocorrência" própria só para calcular o dano com o peso dele. */
const comoOcorrencia = (o: Ocorrencia, p: PassoOcorrencia): Ocorrencia =>
  ({ ...o, id: `${o.id}:passo:${p.id}`, titulo: `${o.titulo} › ${p.titulo}`, regra: { ...o.regra, peso: p.peso }, feitaEm: p.feitaEm, passos: undefined })

/** Soma do XP dos passos. (`energia` = soma v5, só informativa; o gasto v6 vem da tarefa.) */
export function ganhoDosPassos(passos: readonly { peso: Peso }[]): { xp: number; energia: number } {
  return passos.reduce((s, p) => ({ xp: s.xp + XP_POR_PESO[p.peso], energia: s.energia + ENERGIA_POR_PESO[p.peso] }), { xp: 0, energia: 0 })
}

function dano(tipo: 'atraso' | 'falha', o: Ocorrencia, quando: Date, ctx: Contexto): Lancamento | null {
  const p = o.regra.peso
  const dia = isoDia(quando)
  let valor = (tipo === 'atraso' ? DANO_ATRASO : DANO_FALHA)[p]
  const mods: string[] = []
  // Vale tanto o dia em que a perda acontece quanto o dia do próprio item (fazer atrasado depois do escudo não cobra).
  if ((ctx.escudos.has(dia) || ctx.escudos.has(o.dia)) && FATOR_ESCUDO[p] < 1) {
    valor = Math.round(valor * FATOR_ESCUDO[p])
    mods.push(FATOR_ESCUDO[p] === 0 ? 'escudo-zera' : 'escudo-metade')
  }
  if (valor === 0 && mods.length === 0) return null
  // v6: atraso e falha tiram XP, não energia.
  return { ref: o.id, titulo: o.titulo, tipo, quando, dia, alvo: o.regra.alvo, peso: p, xp: -valor || 0, hp: 0, mp: 0, mods }
}

/** Transforma avaliações em lançamentos. O dia de cada lançamento é o dia em que ele ACONTECE. */
export function lancamentosDe(avaliacoes: readonly Avaliacao[], ctx: Contexto): Lancamento[] {
  const out: Lancamento[] = []
  for (const a of avaliacoes) {
    const o = a.ocorrencia
    const passos = o.passos?.length ? o.passos : null
    if (a.status === 'no_prazo' || a.status === 'atrasada') {
      const quando = o.feitaEm!
      const mods: string[] = []
      let xp = passos ? ganhoDosPassos(passos).xp : XP_POR_PESO[o.regra.peso]
      if (dentroDoBuff(quando, o.id, ctx)) { xp = Math.round(xp * BUFF_MULT); mods.push('buff') }
      // v6: fazer GASTA a energia que a pessoa disse (o XP é o prêmio).
      // Etapa 3: Autocuidado/Descanso recuperam o mesmo valor.
      const { hp, mp } = dividir(o.regra.alvo, gastoDe(o.regra))
      const sinal = o.regra.recupera ? 1 : -1
      out.push({ ref: o.id, titulo: o.titulo, tipo: 'ganho', quando, dia: isoDia(quando), alvo: o.regra.alvo, peso: o.regra.peso, xp, hp: sinal * hp || 0, mp: sinal * mp || 0, mods })
      if (!passos && a.status === 'atrasada') { const d = dano('atraso', o, quando, ctx); if (d) out.push(d) }
    }
    if (passos && (a.status === 'no_prazo' || a.status === 'atrasada' || a.status === 'falhou')) {
      // Cada passo responde pelo próprio peso: feito depois do limite = atraso; não feito e estourou = falha.
      for (const p of passos) {
        const po = comoOcorrencia(o, p)
        const d = p.feitaEm
          ? (p.feitaEm > a.limite ? dano('atraso', po, p.feitaEm, ctx) : null)
          : (a.status === 'falhou' ? dano('falha', po, a.limite, ctx) : null)
        if (d) out.push(d)
      }
    } else if (a.status === 'falhou') {
      const d = dano('falha', o, a.limite, ctx); if (d) out.push(d)
    }
  }
  return out
}

/** Pontos prontos de outras tabelas entram no mesmo extrato (positivo = recupera, negativo = gasta). */
export function lancamentosProntos(ganhos: readonly GanhoPronto[]): Lancamento[] {
  return ganhos.map((g) => ({
    ref: g.id, titulo: g.titulo ?? '', tipo: 'ganho' as const, quando: g.quando, dia: g.dia,
    alvo: g.hp !== 0 && g.mp !== 0 ? 'ambos' as const : g.mp !== 0 ? 'mp' as const : 'hp' as const,
    peso: null, xp: g.xp, hp: g.hp, mp: g.mp, mods: [],
  }))
}

// ---------- Simulação de um dia (ordem importa por causa da exaustão) ----------

const limitar = (v: number) => Math.max(0, Math.min(ENERGIA_MAX, v))

/**
 * HP e MP começam em `inicio` (o check-in do sono; sem ele, ENERGIA_BASE) e os lançamentos
 * são aplicados em ordem de horário. Nada é bloqueado: barra baixa só gera aviso.
 * O XP da recompensa só soma ganhos (perdas não atrasam a recompensa da semana).
 */
export function simularDia(dia: string, lancamentos: readonly Lancamento[], escudo: boolean, agora?: Date,
  inicio: { hp: number; mp: number } = { hp: ENERGIA_BASE, mp: ENERGIA_BASE }): EstadoDia {
  const doDia = lancamentos
    .filter((l) => l.dia === dia && (!agora || l.quando <= agora))
    .sort((a, b) => a.quando.getTime() - b.quando.getTime())
  let hp = limitar(inicio.hp), mp = limitar(inicio.mp), xp = 0, xpRecompensa = 0
  const aplicados: Lancamento[] = []
  for (const l of doDia) {
    hp = limitar(hp + l.hp)
    mp = limitar(mp + l.mp)
    xp += l.xp
    if (l.xp > 0) xpRecompensa += l.xp
    aplicados.push(l)
  }
  return { dia, hp, mp, xp, xpRecompensa, exausto: hp < LIMIAR_EXAUSTAO || mp < LIMIAR_EXAUSTAO, escudo, lancamentos: aplicados }
}

// ---------- Escudo: cargas calculadas do histórico ----------

export interface ResumoDia {
  dia: string
  /** Pelo menos uma missão no prazo e nenhuma falha de peso 3 ou 4. */
  consistente: boolean
  escudo: boolean
}

export interface RegrasEscudo { inicial: number; teto: number; diasParaGanhar: number }
/** 1 por semana (toda segunda +1), guarda no máximo 2. Sem bônus por dias consistentes (0 = desligado). */
export const ESCUDO_PADRAO: RegrasEscudo = { inicial: 1, teto: 2, diasParaGanhar: 0 }

export interface SaldoEscudo {
  saldo: number
  /** Dias consistentes seguidos que já contam para a próxima carga. */
  progresso: number
  /** Dias de escudo usados sem carga (o app deve impedir; aparece se o banco tiver algo estranho). */
  semCarga: string[]
}

/**
 * Toda segunda ganha +1 (acumula até o teto).
 * Cada `diasParaGanhar` dias consistentes seguidos dão +1 (0 = desligado). Dia de escudo gasta 1,
 * não conta como consistente e não zera a contagem. Dias devem vir em ordem.
 */
export function saldoEscudos(dias: readonly ResumoDia[], r: RegrasEscudo = ESCUDO_PADRAO): SaldoEscudo {
  let saldo = r.inicial, progresso = 0
  const semCarga: string[] = []
  dias.forEach((d, i) => {
    const [y, m, dd] = d.dia.split('-').map(Number)
    if (i > 0 && new Date(y, m - 1, dd).getDay() === 1) saldo = Math.min(r.teto, saldo + 1)
    if (d.escudo) {
      if (saldo > 0) saldo--
      else semCarga.push(d.dia)
      return
    }
    if (d.consistente && r.diasParaGanhar > 0) {
      progresso++
      if (progresso >= r.diasParaGanhar) { saldo = Math.min(r.teto, saldo + 1); progresso = 0 }
    } else progresso = 0
  })
  return { saldo, progresso, semCarga }
}

/**
 * Escudos disponíveis agora (vale nos dois modos de pontuação): conta só os dias de escudo
 * usados, de `desde` até hoje. Hoje entra se o escudo já está ligado.
 */
export function escudosDisponiveis(escudos: ReadonlySet<string>, hoje: string, desde: string, r: RegrasEscudo = ESCUDO_PADRAO) {
  const dias: ResumoDia[] = []
  const [y, m, d] = desde.split('-').map(Number)
  for (let x = new Date(y, m - 1, d); ; x.setDate(x.getDate() + 1)) {
    const iso = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
    if (iso > hoje) break
    dias.push({ dia: iso, consistente: false, escudo: escudos.has(iso) })
  }
  const antes = saldoEscudos(dias.filter((x) => x.dia < hoje), r)
  const comHoje = saldoEscudos(dias, r)
  return { saldo: escudos.has(hoje) ? comHoje.saldo : antes.saldo, ativo: escudos.has(hoje) }
}

/** Mesma conta, com a janela padrão (8 semanas para trás): é o saldo que o app mostra e respeita. */
export function escudosAgora(escudos: Iterable<string>, hoje: string) {
  const [y, m, d] = hoje.split('-').map(Number)
  const x = new Date(y, m - 1, d - 56)
  const desde = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  return escudosDisponiveis(new Set(escudos), hoje, desde)
}

export function resumoDoDia(dia: string, avaliacoes: readonly Avaliacao[], escudo: boolean): ResumoDia {
  const doDia = avaliacoes.filter((a) => a.ocorrencia.dia === dia)
  const algoNoPrazo = doDia.some((a) => a.status === 'no_prazo')
  const falhaGrave = doDia.some((a) => a.status === 'falhou' && a.ocorrencia.regra.peso >= 3)
  return { dia, consistente: algoNoPrazo && !falhaGrave, escudo }
}

// ---------- Avisos (iguais para todos; o nível de ajuda não mexe nisso) ----------

/** Quando avisar que a tolerância de uma missão vai estourar. */
export const AVISOS = {
  /** Minutos antes de estourar a tolerância para avisar. */
  antesDoLimite: [30] as number[],
  /** Peso mínimo da missão para esse aviso. */
  pesoMinAlerta: 3 as Peso,
}

export type TipoAlerta = 'tolerancia' | 'falhou' | 'exaustao' | 'escudo'
export interface Alerta { tipo: TipoAlerta; texto: string; ref?: string; urgencia: number }

/**
 * Alertas da tela Início, do mais urgente para o menos. A tela mostra no máximo `max`
 * (o resto fica em "ver tudo"), para não poluir.
 */
export function alertas(
  avaliacoes: readonly Avaliacao[], estado: EstadoDia, saldo: number, max = 2,
): Alerta[] {
  const janela = Math.max(30, ...AVISOS.antesDoLimite) * 2
  const out: Alerta[] = []
  for (const a of avaliacoes) {
    const p = a.ocorrencia.regra.peso
    if (a.status === 'pendente' && p >= AVISOS.pesoMinAlerta && a.faltamMin !== null && a.faltamMin <= janela) {
      out.push({ tipo: 'tolerancia', ref: a.ocorrencia.id, urgencia: 100 + p * 10 - Math.min(a.faltamMin, 99),
        texto: `⏳ ${a.ocorrencia.titulo}: faltam ${a.faltamMin} min de tolerância` })
    }
  }
  const falhasHoje = avaliacoes.filter((a) => a.status === 'falhou' && isoDia(a.limite) === estado.dia)
  if (estado.exausto) {
    const qual = estado.hp < LIMIAR_EXAUSTAO && estado.mp < LIMIAR_EXAUSTAO ? 'HP e MP estão' : estado.hp < LIMIAR_EXAUSTAO ? 'O HP (corpo) está' : 'O MP (mente) está'
    out.push({ tipo: 'exaustao', urgencia: 90, texto: `😵 ${qual} no fim. Uma pausa, comer ou beber água ajuda. Prefira coisas leves.` })
  }
  if (!estado.escudo && saldo > 0 && falhasHoje.length >= 2) {
    out.push({ tipo: 'escudo', urgencia: 80, texto: `🛡 Dia pesado? Você tem ${saldo} escudo${saldo > 1 ? 's' : ''}.` })
  }
  return out.sort((a, b) => b.urgencia - a.urgencia).slice(0, max)
}

// ---------- Tudo junto: estado de hoje a partir dos fatos ----------

export interface Entrada {
  ocorrencias: readonly Ocorrencia[]
  ganhosProntos: readonly GanhoPronto[]
  escudos: ReadonlySet<string>
  agora: Date
  /** v6: HP/MP do começo do dia (check-in do sono). */
  inicio?: { hp: number; mp: number }
}

export function estadoDe(dia: string, e: Entrada) {
  const avaliacoes = e.ocorrencias.map((o) => avaliar(o, e.agora))
  const ctx: Contexto = { escudos: e.escudos, buffs: janelasDeBuff(e.ocorrencias) }
  const lanc = [...lancamentosDe(avaliacoes, ctx), ...lancamentosProntos(e.ganhosProntos)]
  return { avaliacoes, estado: simularDia(dia, lanc, e.escudos.has(dia), e.agora, e.inicio), lancamentos: lanc }
}
