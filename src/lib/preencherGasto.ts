// Itens criados antes do Modo RPG (ou sem gasto) ficavam em 0, e aí não havia número para comparar.
// Uma vez por conta, o app preenche esses itens com a sugestão (tipo + classe) e, na 1ª vez que cada um
// é concluído, a janela mostra o número e pergunta se está certo (config.gasto_sugerido).
import type { Compromisso, Config, Missao, Tarefa } from './types'
import { detectarTipo, type TipoTarefa } from './tipos'
import { GASTO_SUGERIDO_BASE, gastoSugerido, perfilDe } from './classes'
import { chaveItem, itemEvento, itemMissao, itemTarefa } from './aprendizado'

export interface Preenchimento {
  tabela: 'tarefas' | 'missoes' | 'compromissos'
  id: string
  gasto: number
  chave: string
}

export function sugestaoPara(titulo: string, categoria: TipoTarefa | null | undefined, c: Config | undefined): number {
  const tipo = categoria ?? detectarTipo(titulo, c?.tipo_palavras)
  return gastoSugerido(tipo, perfilDe(c)) ?? GASTO_SUGERIDO_BASE
}

/** O que preencher: tarefas abertas, hábitos e meus eventos de hoje em diante ou que repetem, com gasto 0/vazio. */
export function gastosAPreencher(d: { tarefas: Tarefa[]; missoes: Missao[]; compromissos: Compromisso[]; config: Config | undefined; userId: string },
  hoje: Date): Preenchimento[] {
  const c = d.config
  const out: Preenchimento[] = []
  const inicioHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  // Tarefa que repete: só a aberta (a próxima) recebe; a chave é pelo título, como no aprendizado.
  for (const t of d.tarefas) {
    if (t.concluida_em || t.gasto) continue
    const gasto = sugestaoPara(t.titulo, t.categoria, c)
    out.push({ tabela: 'tarefas', id: t.id, gasto, chave: chaveItem(itemTarefa(t, c)) })
  }
  for (const m of d.missoes) {
    if (m.gasto) continue
    out.push({ tabela: 'missoes', id: m.id, gasto: sugestaoPara(m.titulo, m.categoria, c), chave: chaveItem(itemMissao(m, c)) })
  }
  for (const e of d.compromissos) {
    if (e.gasto || e.user_id !== d.userId) continue
    if (!e.repete && new Date(e.inicio) < inicioHoje) continue
    out.push({ tabela: 'compromissos', id: e.id, gasto: sugestaoPara(e.titulo, null, c), chave: chaveItem(itemEvento(e)) })
  }
  return out
}
