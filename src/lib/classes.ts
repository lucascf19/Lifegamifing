// Modo RPG (motor v6), etapa 5: 4 classes por 2 eixos, descobertas num mini teste (docs/motor-v6.md §8).
// Não é ciência: é um jeito de o app começar mais perto de você. Tudo pode ser mudado depois.
import type { Config } from './types'
import { recuperaTipo, type TipoTarefa } from './tipos'

export type Folego = 'M' | 'C'
export type Ritmo = 'P' | 'L'
/** Preferência para atividades sociais: gastam, recuperam ou decido em cada uma (pergunta à parte, não vira classe). */
export type EnergiaSocial = 'gasta' | 'recupera' | 'decido'

export interface Perfil { folego: Folego; ritmo: Ritmo; energia_social: EnergiaSocial; feito_em: string }

export interface Classe { id: string; eixos: `${Folego}${Ritmo}`; nome: string; emoji: string; legenda: string; desenho: string }

/** 4 classes: fôlego (cabeça × corpo) e ritmo (plano × embalo). O lado social é uma pergunta à parte,
 *  porque ele só decide se Social gasta ou recupera, e isso a pessoa escolhe item por item. */
export const CLASSES: Classe[] = [
  { id: 'planejador', eixos: 'MP', nome: 'O Planejador', emoji: '🧭', legenda: 'cabeça forte · gosta de plano', desenho: 'estrategista' },
  { id: 'focado', eixos: 'ML', nome: 'O Focado', emoji: '🔍', legenda: 'cabeça forte · vai no embalo', desenho: 'hiperfocado' },
  { id: 'guardiao', eixos: 'CP', nome: 'O Guardião', emoji: '🛡', legenda: 'corpo forte · gosta de plano', desenho: 'guerreiro' },
  { id: 'aventureiro', eixos: 'CL', nome: 'O Aventureiro', emoji: '🧗', legenda: 'corpo forte · vai no embalo', desenho: 'explorador' },
]

export const classeDe = (id: string | null | undefined) => CLASSES.find((x) => x.id === id)
export const classeDosEixos = (f: Folego, r: Ritmo) => CLASSES.find((x) => x.eixos === `${f}${r}`)!
/** Desenho do herói pela classe (ids de classe e de desenho são separados). */
export const desenhoDaClasse = (id: string) => classeDe(id)?.desenho ?? id

// ---------- Mini teste ----------
export type Eixo = 'folego' | 'ritmo'
export interface Pergunta { eixo: Eixo; texto: string; a: string; b: string }
/** Resposta "a" puxa para M (cabeça) e P (plano); "b" para C (corpo) e L (embalo). */
export const PERGUNTAS: Pergunta[] = [
  { eixo: 'folego', texto: 'O que te cansa mais rápido?', a: 'Esforço físico (carregar, limpar, exercício)', b: 'Esforço mental (contas, estudo, burocracia)' },
  { eixo: 'ritmo', texto: 'Sua agenda ideal:', a: 'Tudo com hora marcada', b: 'Decidir na hora' },
  { eixo: 'folego', texto: 'Um dia inteiro no computador ou estudando:', a: 'Aguento bem', b: 'Me esgota' },
  { eixo: 'ritmo', texto: 'Quando um plano muda de última hora:', a: 'Me incomoda', b: 'Tudo bem, me adapto' },
  { eixo: 'folego', texto: 'Um dia inteiro de trabalho braçal (faxina, mudança, quintal):', a: 'Me esgota', b: 'Aguento bem' },
  { eixo: 'ritmo', texto: 'Lembretes do app:', a: 'Vários, no horário certo', b: 'Poucos, só o essencial' },
]

/** Respostas ('a'/'b' na ordem de PERGUNTAS) → eixos. Empate não acontece (3 perguntas por eixo). */
export function resultado(respostas: ('a' | 'b')[]): { folego: Folego; ritmo: Ritmo } {
  const conta = (e: Eixo) => PERGUNTAS.reduce((n, p, i) => n + (p.eixo === e && respostas[i] === 'a' ? 1 : 0), 0)
  return { folego: conta('folego') >= 2 ? 'M' : 'C', ritmo: conta('ritmo') >= 2 ? 'P' : 'L' }
}

export const perfilDe = (c: Config | undefined): Perfil | null => c?.perfil ?? null

// ---------- O que a classe muda (só sugestões e padrões; a pessoa decide) ----------
export const GASTO_SUGERIDO_BASE = 10
/** Fôlego: o lado forte gasta menos, o fraco mais. Só HP/MP, nunca XP. */
export function gastoSugerido(tipo: TipoTarefa | null, p: Perfil | null): number | null {
  if (!p || !tipo) return null
  if (tipo === 'fisico') return p.folego === 'C' ? 8 : 12
  if (tipo === 'mental') return p.folego === 'M' ? 8 : 12
  return GASTO_SUGERIDO_BASE
}
/** Ritmo: tolerância padrão dos itens novos (Planejado é mais exato; Livre, 1 h). */
export const toleranciaPadrao = (p: Perfil | null) => (p?.ritmo === 'P' ? 30 : 60)
/** Social: recupera para quem disse que gente recarrega. "Decido em cada um" começa gastando. */
export const socialRecupera = (p: Perfil | null) => p?.energia_social === 'recupera'

/** Gasta ou recupera: o que a pessoa marcou no item; senão o tipo (Social segue a preferência do teste). */
export function recuperaDe(recupera: boolean | null | undefined, tipo: TipoTarefa | null | undefined, c: Config | undefined): boolean {
  if (recupera != null) return recupera
  if (tipo === 'social') return socialRecupera(perfilDe(c))
  return recuperaTipo(tipo)
}

export function efeitos(cl: Classe, energiaSocial: EnergiaSocial): string[] {
  const [f, r] = cl.eixos
  return [
    f === 'M' ? '🧠 Mente forte: o app sugere gasto menor no que é Mental e maior no Físico.' : '💪 Corpo forte: o app sugere gasto menor no que é Físico e maior no Mental.',
    energiaSocial === 'recupera' ? '🗣 Social começa RECUPERANDO energia.' : energiaSocial === 'gasta' ? '🗣 Social começa GASTANDO energia.' : '🗣 Social: você decide em cada um (começa gastando).',
    r === 'P' ? '⏰ Planejado: itens novos vêm com 30 min de tolerância.' : '🌊 No embalo: itens novos vêm com 1 h de tolerância.',
  ].filter(Boolean)
}
