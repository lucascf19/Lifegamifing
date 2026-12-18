// Modo RPG (motor v6), etapa 3: tipo de tarefa (docs/motor-v6.md §6).
// O tipo é descoberto pelas palavras do título (offline) e pelas correções da própria pessoa.
// Ele preenche o "Cansa" (corpo/mente) e diz se o item GASTA ou RECUPERA. O valor continua sendo da pessoa.
import type { Alvo } from './motor'

export type TipoTarefa = 'fisico' | 'mental' | 'social' | 'autocuidado' | 'descanso'

export const TIPOS: Record<TipoTarefa, { nome: string; emoji: string; alvo: Alvo; recupera: boolean }> = {
  fisico: { nome: 'Físico', emoji: '💪', alvo: 'hp', recupera: false },
  mental: { nome: 'Mental', emoji: '🧠', alvo: 'mp', recupera: false },
  social: { nome: 'Social', emoji: '🗣', alvo: 'mp', recupera: false },
  autocuidado: { nome: 'Autocuidado', emoji: '🛁', alvo: 'ambos', recupera: true },
  descanso: { nome: 'Descanso', emoji: '😌', alvo: 'ambos', recupera: true },
}
export const LISTA_TIPOS = Object.keys(TIPOS) as TipoTarefa[]

export const recuperaTipo = (t: TipoTarefa | null | undefined) => !!t && TIPOS[t]?.recupera

/** Palavras (sem acento, minúsculas). A primeira palavra do título que bate decide. */
const PALAVRAS: Record<TipoTarefa, string> = {
  fisico: `academia treino treinar correr corrida caminhar caminhada malhar musculacao bike bicicleta pedalar nadar natacao
    calistenia alongar alongamento exercicio exercicios flexao abdominal grama faxina limpar limpeza lavar varrer aspirar
    carregar mudanca jardim jardinagem louca roupas cozinhar mercado feira compras obra montar consertar pintar futebol
    yoga pilates escada arrumar organizar-casa capinar podar lavanderia passear-cachorro trilha danca dancar luta`,
  mental: `estudar estudo ler leitura curso aula prova trabalho trabalhar relatorio planilha email emails codigo programar projeto
    pagar conta contas banco boleto imposto declarar declaracao planejar planejamento organizar revisar escrever documento
    documentos pesquisar pesquisa orcamento financeiro agendar marcar resolver burocracia cadastro formulario apresentar
    preparar calcular analisar ingles idioma tarefa licao dever`,
  social: `reuniao ligar ligacao telefonar visita visitar festa aniversario encontro sogra sogro mae pai familia amigo amigos amiga
    amigas conversar conversa call chamada entrevista igreja culto casamento churrasco mensagem mensagens responder whatsapp
    evento cliente clientes vizinho vizinha networking palestra grupo turma`,
  autocuidado: `banho dentista medico medica consulta terapia psicologo psicologa psiquiatra remedio cabelo barba unha unhas skincare
    cuidar exame exames vacina fisioterapia fisio massagem dermatologista nutricionista hidratar cortar-cabelo`,
  descanso: `descansar descanso cochilo cochilar soneca dormir meditar meditacao relaxar relaxamento filme filmes serie series jogar
    game games videogame musica pausa ferias folga praia lazer hobby desenhar`,
}

const MAPA = new Map<string, TipoTarefa>()
for (const t of LISTA_TIPOS) for (const p of PALAVRAS[t].split(/\s+/)) if (p && !p.includes('-')) MAPA.set(p, t)

/** Palavras que não dizem nada sobre o tipo (não são aprendidas). */
const VAZIAS = new Set('fazer sobre depois antes amanha hoje todos todas minha minhas meus pelo pela numa para pras pros esse essa isso aquele aquela muito pouco mais menos ainda semana mes'.split(' '))

export const normalizar = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean)

/** Tipo pelo título: primeiro as correções da pessoa, depois a lista. null = não reconheceu. */
export function detectarTipo(titulo: string, correcoes: Record<string, TipoTarefa> = {}): TipoTarefa | null {
  const ps = normalizar(titulo)
  for (const p of ps) if (correcoes[p] && TIPOS[correcoes[p]]) return correcoes[p]
  for (const p of ps) { const t = MAPA.get(p); if (t) return t }
  return null
}

/** Ao corrigir o tipo, lembra as palavras do título (ex.: "Ver sogra" → Social guarda "sogra"). */
export function aprenderTipo(titulo: string, tipo: TipoTarefa, correcoes: Record<string, TipoTarefa> = {}): Record<string, TipoTarefa> {
  const novas: Record<string, TipoTarefa> = { ...correcoes }
  for (const p of normalizar(titulo)) {
    if (p.length < 4 || VAZIAS.has(p) || /^\d+$/.test(p)) continue
    if (MAPA.get(p) === tipo) { delete novas[p]; continue }
    novas[p] = tipo
  }
  return novas
}
