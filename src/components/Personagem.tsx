import { useEffect, useRef, useState } from 'react'
import type { Config } from '../lib/types'
import { isoDia } from '../lib/dates'
import { temaAtual, type Tema } from '../tema/tema'
import { Sprite } from './Sprite'
import { Bicho } from './Bichos'
import { desenhoDaClasse } from '../lib/classes'
import { EMOCOES, type Emocao } from '../lib/sono'
import { pintar, temCor, type Cores } from '../lib/pintura'

/** Personagens que dá para escolher em cada tema (só a aparência; a classe continua a mesma). */
export const PERSONAGENS: Record<Tema, { id: string; nome: string }[]> = {
  escuro: [
    { id: 'guerreiro', nome: 'Guerreiro' },
    { id: 'mago', nome: 'Mago' },
    { id: 'hiperfocado', nome: 'Mago de capa vermelha' },
    { id: 'explorador', nome: 'Explorador' },
    { id: 'andarilho', nome: 'Andarilho de capuz' },
    { id: 'estrategista', nome: 'Organizador de óculos' },
    { id: 'bardo', nome: 'Bardo com alaúde' },
    { id: 'capitao', nome: 'Capitão' },
    { id: 'barbudo', nome: 'Barbudo de camiseta amarela' },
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

/** Escolhido para o tema; sem escolha: no escuro, o desenho da classe (ver CLASSES.desenho); no claro, o cachorrinho;
 *  no alienígena, o alienzinho. */
export function personagemDe(config: Config | undefined, classe: string, tema: Tema = temaAtual()): string {
  const id = config?.personagem?.[tema]
  if (id && PERSONAGENS[tema].some((p) => p.id === id)) return id
  if (tema === 'claro') return 'cachorrinho'
  if (tema === 'alien') return 'alienzinho'
  return desenhoDaClasse(classe)
}

/** Personagens desenhados como imagem (uma por emoção), em vez de vetor. Com `-partes.png`, dá para trocar as cores. */
const IMAGENS: Record<string, Record<string, string>> = {
  barbudo: Object.fromEntries(Object.entries(import.meta.glob('../assets/barbudo/*.webp', { eager: true, import: 'default' }) as Record<string, string>)
    .map(([caminho, url]) => [caminho.replace(/^.*\/|\.webp$/g, ''), url])),
}
const MAPAS: Record<string, Record<string, string>> = {
  barbudo: Object.fromEntries(Object.entries(import.meta.glob('../assets/barbudo/*-partes.png', { eager: true, import: 'default' }) as Record<string, string>)
    .map(([caminho, url]) => [caminho.replace(/^.*\/|-partes\.png$/g, ''), url])),
}

/** Personagens que aceitam troca de cor. */
export const COLORIVEIS = new Set(Object.keys(MAPAS))
/** Cores originais (para o seletor começar delas). */
export const CORES_ORIGINAIS: Record<string, Required<Cores>> = {
  barbudo: { camiseta: '#f6d21e', calca: '#3a3a3c', pele: '#f3c8a2', cabelo: '#2e2e30' },
}

function ImagemPersonagem({ id, tamanho, pulando, emocao, cores }: { id: string; tamanho: number; pulando?: boolean; emocao: Emocao; cores?: Cores }) {
  const base = IMAGENS[id][emocao] ?? IMAGENS[id].bem
  const mapa = MAPAS[id]?.[emocao] ?? MAPAS[id]?.bem
  const [pintada, setPintada] = useState<{ de: string; url: string } | null>(null)
  const chave = temCor(cores) && mapa ? `${base}|${JSON.stringify(cores)}` : ''
  useEffect(() => {
    if (!chave || !mapa || !cores) return
    let vivo = true
    pintar(base, mapa, cores).then((url) => { if (vivo) setPintada({ de: chave, url }) }).catch(() => { /* fica a original */ })
    return () => { vivo = false }
  }, [chave]) // eslint-disable-line react-hooks/exhaustive-deps
  const src = chave && pintada?.de === chave ? pintada.url : base
  return <img className={pulando ? 'sprite heroi imagem pulando' : 'sprite heroi imagem'} src={src}
    width={tamanho} height={tamanho} alt="" aria-hidden draggable={false} />
}

/** Desenha um personagem pelo id (heróis em vetor no escuro e no alienígena, bichinho no claro, ou imagem por emoção). */
export function DesenhoPersonagem({ id, tamanho = 96, pulando, emocao = 'bem', cores }: { id: string; tamanho?: number; pulando?: boolean; emocao?: Emocao; cores?: Cores }) {
  if (IMAGENS[id]) return <ImagemPersonagem id={id} tamanho={tamanho} pulando={pulando} emocao={emocao} cores={cores} />
  return PERSONAGENS.claro.some((p) => p.id === id)
    ? <Bicho id={id} tamanho={tamanho} pulando={pulando} emocao={emocao} />
    : <Sprite classe={id} tamanho={tamanho} pulando={pulando} emocao={emocao} />
}

/** Balãozinho de cada emoção (vale para qualquer personagem, de qualquer tema). */
const BALAO: Partial<Record<Emocao, string>> = { corpo: '💧', cabeca: '💫', exausto: 'Zzz', sono: '🥱', radiante: '✨' }

type Efeito = { tipo: 'dano' | 'cura'; texto: string; n: number }
const CHAVE_VISTA = 'energia-vista'

/**
 * v6 etapa 3: o personagem "sente" quando a energia muda — treme e pisca vermelho quando cai,
 * brilha quando sobe, com o número flutuando. Também ao abrir o app, se caiu desde a última vez (mesmo dia).
 */
function useEfeitoEnergia(energia?: { hp: number; mp: number }): Efeito | null {
  const [ef, setEf] = useState<Efeito | null>(null)
  const ant = useRef<{ hp: number; mp: number } | null>(null)
  const hp = energia?.hp, mp = energia?.mp
  useEffect(() => {
    if (hp === undefined || mp === undefined) return
    let antes = ant.current
    if (!antes) {
      try {
        const v = JSON.parse(localStorage.getItem(CHAVE_VISTA) ?? 'null') as { dia: string; hp: number; mp: number } | null
        if (v && v.dia === isoDia()) antes = v
      } catch { /* sem histórico */ }
    }
    ant.current = { hp, mp }
    try { localStorage.setItem(CHAVE_VISTA, JSON.stringify({ dia: isoDia(), hp, mp })) } catch { /* ignora */ }
    if (!antes) return
    const dHp = hp - antes.hp, dMp = mp - antes.mp
    if (!dHp && !dMp) return
    const partes = [dHp ? `${dHp > 0 ? '+' : '−'}${Math.abs(dHp)} HP` : '', dMp ? `${dMp > 0 ? '+' : '−'}${Math.abs(dMp)} MP` : ''].filter(Boolean)
    setEf((e) => ({ tipo: dHp + dMp < 0 ? 'dano' : 'cura', texto: partes.join(' '), n: (e?.n ?? 0) + 1 }))
    const t = window.setTimeout(() => setEf(null), 1600)
    return () => window.clearTimeout(t)
  }, [hp, mp])
  return ef
}

/** O personagem do herói, conforme o tema ligado e a escolha da pessoa.
 *  v6: com `emocao`, mostra como está a energia (postura, animação e balãozinho). */
export function Personagem({ config, classe, tamanho, pulando, emocao, energia }: {
  config: Config | undefined; classe: string; tamanho?: number; pulando?: boolean; emocao?: Emocao
  /** HP/MP atuais: quando mudam, o personagem treme (dano) ou brilha (recuperou). */
  energia?: { hp: number; mp: number }
}) {
  const ef = useEfeitoEnergia(energia)
  const id = personagemDe(config, classe)
  const desenho = <DesenhoPersonagem id={id} cores={config?.cores_personagem?.[id]} tamanho={tamanho} pulando={emocao ? emocao === 'radiante' : pulando} emocao={emocao} />
  if (!emocao && !energia) return desenho
  const balao = emocao && BALAO[emocao]
  return (
    <span className={`personagem-emocao ${emocao ? `emocao-${emocao}` : ''} ${ef ? `efeito-${ef.tipo}` : ''}`} key={ef ? `ef${ef.n}` : undefined}
      title={emocao && EMOCOES[emocao].frase} role="img" aria-label={emocao ? `Personagem ${EMOCOES[emocao].frase}` : 'Personagem'}>
      {desenho}
      {balao && <span className="emocao-balao" aria-hidden>{balao}</span>}
      {ef && <span className={`efeito-num ${ef.tipo}`} aria-live="polite">{ef.texto}</span>}
    </span>
  )
}
