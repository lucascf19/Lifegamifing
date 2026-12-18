// Modo RPG (motor v6), etapa 4: o app aprende com as respostas (docs/motor-v6.md §6).
// Decisão do usuário: a resposta "cansou mais/menos" ajusta SÓ aquele item (o gasto dele), ~20% por resposta.
// Pergunta só enquanto aprende o item (primeiras vezes) e no máximo MAX_POR_DIA vezes por dia.
import type { Alvo } from './motor'
import { dividir, XP_POR_PESO, type Peso } from './motor'
import { normalizar } from './tipos'
import type { Compromisso, Conclusao, Config, Missao, Registro, Tarefa } from './types'
import { recuperaDe } from './classes'
import { isoDia } from './dates'
import { XP_TREINO, treinoPor30, treinosDoDia, type SaudeDia } from './saude'

export const MAX_POR_DIA = 5
export const PERGUNTAS_POR_ITEM = 6
export const PASSO = 0.2
/** "Cansou mais" num item que não gastava nada: começa com este valor. */
export const GASTO_INICIAL = 5

export type Resposta = 'menos' | 'esperado' | 'mais'
export type TipoItem = 'tarefa' | 'missao' | 'compromisso' | 'refeicao' | 'higiene' | 'treino'

export interface ItemResultado {
  tipo: TipoItem
  /** id da linha (tarefa/missão/evento) ou o item da rotina (cafe, banho…) */
  id: string
  titulo: string
  alvo: Alvo
  gasto: number
  recupera: boolean
  xp: number
}

/** Recarga padrão das rotinas fixas (o que o banco grava hoje). */
export const RECARGA_PADRAO: Record<'refeicao' | 'higiene', number> = { refeicao: 8, higiene: 4 }

/** Chave do item para contar as respostas. Tarefa que repete vira outra linha a cada vez: conta pelo título. */
export function chaveItem(i: Pick<ItemResultado, 'tipo' | 'id' | 'titulo'>): string {
  return i.tipo === 'tarefa' ? `tarefa:${normalizar(i.titulo).join(' ')}` : `${i.tipo}:${i.id}`
}

type Aprendizado = NonNullable<Config['aprendizado']>
const vazio = (): Aprendizado => ({ n: {}, dia: '', hoje: 0 })

/** Ainda pergunta deste item hoje? */
export function podePerguntar(a: Config['aprendizado'], chave: string, hoje: string): boolean {
  const x = a ?? vazio()
  const feitasHoje = x.dia === hoje ? x.hoje : 0
  return feitasHoje < MAX_POR_DIA && (x.n[chave] ?? 0) < PERGUNTAS_POR_ITEM
}

/** Conta uma pergunta respondida (fechar a janela não conta). */
export function contar(a: Config['aprendizado'], chave: string, hoje: string): Aprendizado {
  const x = a ?? vazio()
  return { n: { ...x.n, [chave]: (x.n[chave] ?? 0) + 1 }, dia: hoje, hoje: (x.dia === hoje ? x.hoje : 0) + 1 }
}

const fator = (r: Resposta | null | undefined) => (r === 'mais' ? PASSO : r === 'menos' ? -PASSO : 0)

/**
 * Novo gasto do item. `corpo` e `cabeca` são as respostas de cada lado (só os lados que o item usa).
 * Com "ambos", cada lado responde por metade do valor.
 */
export function ajustarGasto(gasto: number, alvo: Alvo, corpo: Resposta | null, cabeca: Resposta | null): number {
  const f = alvo === 'hp' ? fator(corpo) : alvo === 'mp' ? fator(cabeca) : (fator(corpo) + fator(cabeca)) / 2
  if (!f) return gasto
  if (gasto <= 0) return f > 0 ? GASTO_INICIAL : 0
  let novo = Math.round(gasto * (1 + f))
  if (novo === gasto) novo += f > 0 ? 1 : -1  // valores pequenos ainda mudam
  return Math.max(0, Math.min(100, novo))
}

/** Lados que fazem sentido perguntar para o item. */
export const lados = (alvo: Alvo) => ({ corpo: alvo !== 'mp', cabeca: alvo !== 'hp' })

export function textoEnergia(alvo: Alvo, valor: number, recupera: boolean): string {
  const { hp, mp } = dividir(alvo, valor)
  const s = recupera ? '+' : '−'
  return [hp ? `${s}${hp} HP` : '', mp ? `${s}${mp} MP` : ''].filter(Boolean).join(' ')
}

/** "🎉 +25 XP ao custo de apenas 6 HP!" */
export function textoResultado(i: ItemResultado): string {
  const xp = i.xp > 0 ? `+${i.xp} XP` : 'Feito'
  if (!i.gasto) return `🎉 ${xp} sem gastar energia!`
  const { hp, mp } = dividir(i.alvo, i.gasto)
  const e = [hp ? `${hp} HP` : '', mp ? `${mp} MP` : ''].filter(Boolean).join(' e ')
  return i.recupera ? `🎉 ${xp} e ainda recuperou ${e}!` : `🎉 ${xp} ao custo de apenas ${e}!`
}

/** O que mudou, para mostrar na hora ("Da próxima vez: −18 MP em vez de −15"). */
export function textoMudanca(i: ItemResultado, novo: number): string {
  if (novo === i.gasto) return 'Anotado: foi o esperado. Continua igual.'
  const antes = i.gasto ? textoEnergia(i.alvo, i.gasto, i.recupera) : (i.recupera ? 'não recuperava' : 'não gastava')
  const depois = novo ? textoEnergia(i.alvo, novo, i.recupera) : (i.recupera ? 'não recupera' : 'não gasta')
  const verbo = i.recupera ? (novo > i.gasto ? 'te recarrega mais' : 'te recarrega menos') : (novo > i.gasto ? 'te cansa mais' : 'te cansa menos')
  return `Anotado: isso ${verbo} do que eu achava. A partir de agora: ${depois} em vez de ${antes}.`
}

export const xpDoPeso = (p: Peso | null | undefined) => XP_POR_PESO[(p ?? 2) as Peso]

// ---------- Resumo da noite e "O que te cansa" ----------

export interface DadosItens {
  tarefas: Tarefa[]; missoes: Missao[]; compromissos: Compromisso[]; conclusoes: Conclusao[]; registros: Registro[]
  config: Config | undefined; userId: string
  /** v6 etapa 6: treinos do Health Connect. */
  saude?: SaudeDia[]
}

const NOMES_ROTINA: Record<string, string> = {
  cafe: 'Café da manhã', almoco: 'Almoço', jantar: 'Jantar', banho: 'Banho', dentes_manha: 'Dentes (manhã)', dentes_noite: 'Dentes (noite)',
}

export const itemTarefa = (t: Tarefa, c?: Config): ItemResultado => ({
  tipo: 'tarefa', id: t.id, titulo: t.titulo, alvo: t.energia, gasto: t.gasto ?? 0, recupera: recuperaDe(t.recupera, t.categoria, c),
  xp: t.passos?.length ? t.passos.reduce((n, p) => n + xpDoPeso(p.peso), 0) : xpDoPeso(t.peso),
})
export const itemMissao = (m: Missao, c?: Config): ItemResultado => ({
  tipo: 'missao', id: m.id, titulo: m.titulo, alvo: m.energia, gasto: m.gasto ?? 0, recupera: recuperaDe(m.recupera, m.categoria, c), xp: xpDoPeso(m.peso),
})
export const itemEvento = (c: Compromisso): ItemResultado => ({
  tipo: 'compromisso', id: c.id, titulo: c.titulo, alvo: c.energia ?? 'mp', gasto: c.gasto ?? 0, recupera: !!c.recupera, xp: 10,
})
export const itemRotina = (tipo: 'refeicao' | 'higiene', id: string, c: Config | undefined): ItemResultado => ({
  tipo, id, titulo: NOMES_ROTINA[id] ?? id, alvo: 'hp', gasto: c?.recarga?.[id] ?? RECARGA_PADRAO[tipo], recupera: true, xp: tipo === 'refeicao' ? 5 : 3,
})

/** Treinos do Health Connect: um item só ("Treino"), com o gasto a cada 30 min (config.recarga.treino). */
export const itemTreino = (c: Config | undefined): ItemResultado => ({
  tipo: 'treino', id: 'treino', titulo: 'Treino (a cada 30 min)', alvo: 'hp', gasto: treinoPor30(c), recupera: false, xp: XP_TREINO,
})

/** O que foi feito hoje (para o resumo da noite). */
export function feitosHoje(d: DadosItens, agora = new Date()): ItemResultado[] {
  const hoje = isoDia(agora)
  const out: ItemResultado[] = []
  for (const t of d.tarefas) if (t.concluida_em && isoDia(new Date(t.concluida_em)) === hoje) out.push(itemTarefa(t, d.config))
  for (const c of d.conclusoes) {
    if (c.dia !== hoje) continue
    const m = c.missao_id ? d.missoes.find((x) => x.id === c.missao_id) : null
    if (m) out.push(itemMissao(m, d.config))
    const ev = c.compromisso_id ? d.compromissos.find((x) => x.id === c.compromisso_id && x.user_id === d.userId) : null
    if (ev) out.push(itemEvento(ev))
  }
  for (const r of d.registros)
    if (r.dia === hoje && !r.pulada && r.item && (r.tipo === 'refeicao' || r.tipo === 'higiene')) out.push(itemRotina(r.tipo, r.item, d.config))
  if (d.config?.saude?.ligado && treinosDoDia(d.saude ?? [], hoje).length) out.push(itemTreino(d.config))
  return out
}

/** "O que te cansa": o que mais gasta e o que mais recarrega (hábitos, tarefas abertas, eventos que repetem, rotinas). */
export function perfilDeCansaco(d: DadosItens): { cansa: ItemResultado[]; recarrega: ItemResultado[] } {
  const vistos = new Set<string>()
  const todos: ItemResultado[] = []
  const add = (i: ItemResultado) => { const k = chaveItem(i); if (!vistos.has(k)) { vistos.add(k); todos.push(i) } }
  d.missoes.forEach((m) => add(itemMissao(m, d.config)))
  // Tarefas: a mais recente de cada título (as que repetem viram várias linhas).
  ;[...d.tarefas].sort((a, b) => b.created_at.localeCompare(a.created_at)).forEach((t) => add(itemTarefa(t, d.config)))
  d.compromissos.filter((c) => c.user_id === d.userId && c.repete).forEach((c) => add(itemEvento(c)))
  for (const id of ['cafe', 'almoco', 'jantar']) add(itemRotina('refeicao', id, d.config))
  if (d.config?.saude?.ligado) add(itemTreino(d.config))
  for (const id of ['banho', 'dentes_manha', 'dentes_noite']) add(itemRotina('higiene', id, d.config))
  const com = todos.filter((i) => i.gasto > 0)
  return {
    cansa: com.filter((i) => !i.recupera).sort((a, b) => b.gasto - a.gasto).slice(0, 10),
    recarrega: com.filter((i) => i.recupera).sort((a, b) => b.gasto - a.gasto).slice(0, 10),
  }
}

/** Quantas respostas o app já tem deste item. */
export const respostasDe = (c: Config | undefined, i: ItemResultado) => c?.aprendizado?.n[chaveItem(i)] ?? 0
