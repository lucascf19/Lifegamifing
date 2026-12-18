import type { Config } from '../lib/types'
import { temaAtual, type Tema } from '../tema/tema'
import { Sprite } from './Sprite'
import { Bicho } from './Bichos'
import { EMOCOES, type Emocao } from '../lib/sono'

/** Personagens que dá para escolher em cada tema (só a aparência; a classe continua a mesma). */
export const PERSONAGENS: Record<Tema, { id: string; nome: string }[]> = {
  escuro: [
    { id: 'guerreiro', nome: 'Guerreiro' },
    { id: 'mago', nome: 'Mago' },
    { id: 'hiperfocado', nome: 'Mago de capa vermelha' },
    { id: 'explorador', nome: 'Explorador' },
  ],
  claro: [
    { id: 'cachorrinho', nome: 'Cachorrinho' },
    { id: 'gatinho', nome: 'Gatinho' },
  ],
  alien: [
    { id: 'alienzinho', nome: 'Alienzinho' },
    { id: 'disco', nome: 'Alien no disco voador' },
  ],
}

/** Escolhido para o tema; sem escolha: no escuro, o desenho da classe; no claro, o cachorrinho;
 *  no alienígena, o alienzinho. */
export function personagemDe(config: Config | undefined, classe: string, tema: Tema = temaAtual()): string {
  const id = config?.personagem?.[tema]
  if (id && PERSONAGENS[tema].some((p) => p.id === id)) return id
  if (tema === 'claro') return 'cachorrinho'
  if (tema === 'alien') return 'alienzinho'
  return classe
}

/** Desenha um personagem pelo id (heróis em vetor no escuro e no alienígena, bichinho no claro). */
export function DesenhoPersonagem({ id, tamanho, pulando, emocao }: { id: string; tamanho?: number; pulando?: boolean; emocao?: Emocao }) {
  return PERSONAGENS.claro.some((p) => p.id === id)
    ? <Bicho id={id} tamanho={tamanho} pulando={pulando} emocao={emocao} />
    : <Sprite classe={id} tamanho={tamanho} pulando={pulando} emocao={emocao} />
}

/** Balãozinho de cada emoção (vale para qualquer personagem, de qualquer tema). */
const BALAO: Partial<Record<Emocao, string>> = { corpo: '💧', cabeca: '💫', exausto: 'Zzz', sono: '🥱', radiante: '✨' }

/** O personagem do herói, conforme o tema ligado e a escolha da pessoa.
 *  v6: com `emocao`, mostra como está a energia (postura, animação e balãozinho). */
export function Personagem({ config, classe, tamanho, pulando, emocao }: {
  config: Config | undefined; classe: string; tamanho?: number; pulando?: boolean; emocao?: Emocao
}) {
  const desenho = <DesenhoPersonagem id={personagemDe(config, classe)} tamanho={tamanho} pulando={emocao ? emocao === 'radiante' : pulando} emocao={emocao} />
  if (!emocao) return desenho
  const balao = BALAO[emocao]
  return (
    <span className={`personagem-emocao emocao-${emocao}`} title={EMOCOES[emocao].frase} role="img" aria-label={`Personagem ${EMOCOES[emocao].frase}`}>
      {desenho}
      {balao && <span className="emocao-balao" aria-hidden>{balao}</span>}
    </span>
  )
}
