import type { Config } from '../lib/types'
import { temaAtual, type Tema } from '../tema/tema'
import { Sprite } from './Sprite'
import { Bicho } from './Bichos'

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

/** Desenha um personagem pelo id (pixel art no escuro e no alienígena, bichinho no claro). */
export function DesenhoPersonagem({ id, tamanho, pulando }: { id: string; tamanho?: number; pulando?: boolean }) {
  return PERSONAGENS.claro.some((p) => p.id === id)
    ? <Bicho id={id} tamanho={tamanho} pulando={pulando} />
    : <Sprite classe={id} tamanho={tamanho} pulando={pulando} />
}

/** O personagem do herói, conforme o tema ligado e a escolha da pessoa. */
export function Personagem({ config, classe, tamanho, pulando }: { config: Config | undefined; classe: string; tamanho?: number; pulando?: boolean }) {
  return <DesenhoPersonagem id={personagemDe(config, classe)} tamanho={tamanho} pulando={pulando} />
}
