// Lote 5 (v18): Notas estilo Keep — notas de texto, listas com checkbox, compartilhar com a parceria
// e nota ligada a uma tarefa. As regras de acesso ficam no banco: a pessoa vê as notas dela e as
// que a parceria compartilhou (pode editar e marcar itens dessas, mas só o dono apaga ou desliga o compartilhamento).
import { z } from 'npm:zod@^4.3.6'
import { type Cliente, type Resposta, erro, falhou, id, ok } from './comum.ts'

const COR = z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable()

// deno-lint-ignore no-explicit-any
type Linha = any

/** Minúsculas e sem acento (igual ao app, src/lib/notasLogica.ts). */
export const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Nome que aparece da nota (igual ao app). */
export function nomeDaNota(n: { titulo: string; texto: string; itens?: { texto: string }[] }) {
  const t = n.titulo.trim() || n.texto.trim().split(/\r?\n/)[0] || n.itens?.[0]?.texto || ''
  return t.length > 60 ? t.slice(0, 59) + '…' : t || 'Nota sem título'
}

/** Acha um item pelo id ou pelo texto (sem acento, exato ou começo). */
export function acharItem(itens: { id: string; texto: string }[], ref: string) {
  const r = normal(ref.trim())
  return itens.find((i) => i.id === ref) ?? itens.find((i) => normal(i.texto) === r) ?? itens.find((i) => normal(i.texto).startsWith(r))
}

async function itensDa(sb: Cliente, nota: string): Promise<Linha[]> {
  const r = await sb.from('nota_itens').select('id,texto,feito,ordem').eq('nota_id', nota).order('ordem')
  falhou(r.error)
  return r.data
}

/** Acha a nota pelo id ou pelo nome (título ou começo do texto). Devolve a nota ou uma mensagem. */
async function acharNota(sb: Cliente, a: { nota_id?: string; nome?: string }): Promise<Linha | string> {
  if (a.nota_id) {
    const r = await sb.from('notas').select('*').eq('id', a.nota_id).maybeSingle()
    falhou(r.error)
    return r.data ?? 'Nota não encontrada.'
  }
  if (!a.nome) return 'Diga a nota (nota_id ou nome).'
  const r = await sb.from('notas').select('*').order('updated_at', { ascending: false }).limit(500)
  falhou(r.error)
  const alvo = normal(a.nome.trim())
  const lista: Linha[] = r.data
  const nome = (n: Linha) => normal(nomeDaNota(n))
  const achadas = lista.filter((n) => nome(n) === alvo).length ? lista.filter((n) => nome(n) === alvo) : lista.filter((n) => nome(n).includes(alvo))
  if (!achadas.length) return `Nenhuma nota com "${a.nome}". Use ver_notas.`
  if (achadas.length > 1) return `Mais de uma nota com "${a.nome}": ${achadas.slice(0, 5).map((n) => `${nomeDaNota(n)} (${n.id})`).join(', ')}. Use o nota_id.`
  return achadas[0]
}

/** Nota completa, como o app mostra (com os itens e as tarefas ligadas). */
export async function notaCompleta(sb: Cliente, eu: string, n: Linha) {
  const [itens, tar] = await Promise.all([
    n.tipo === 'lista' ? itensDa(sb, n.id) : Promise.resolve([]),
    sb.from('tarefas').select('id,titulo,data_limite,concluida_em').eq('user_id', eu).eq('nota_id', n.id).limit(20),
  ])
  return {
    nota_id: n.id, nome: nomeDaNota({ ...n, itens }), tipo: n.tipo, titulo: n.titulo,
    ...(n.tipo === 'texto' ? { texto: n.texto } : {
      itens: itens.map((i: Linha) => ({ item_id: i.id, texto: i.texto, feito: i.feito })),
      faltam: itens.filter((i: Linha) => !i.feito).length,
    }),
    cor: n.cor, fixada: n.fixada, arquivada: n.arquivada,
    compartilhada: n.compartilhada, minha: n.user_id === eu,
    tarefas_ligadas: (tar.data ?? []).map((t: Linha) => ({ id: t.id, titulo: t.titulo, data: t.data_limite, feita: !!t.concluida_em })),
  }
}

/** Para ver_dia / ver_tarefa: o conteúdo das notas ligadas a estas tarefas (id da nota → resumo). */
export async function notasDasTarefas(sb: Cliente, ids: string[]): Promise<Map<string, unknown>> {
  const m = new Map<string, unknown>()
  const unicos = [...new Set(ids.filter(Boolean))]
  if (!unicos.length) return m
  const [n, i] = await Promise.all([
    sb.from('notas').select('id,tipo,titulo,texto').in('id', unicos),
    sb.from('nota_itens').select('nota_id,texto,feito,ordem').in('nota_id', unicos).order('ordem'),
  ])
  if (n.error || i.error) return m
  for (const x of n.data as Linha[]) {
    const itens = (i.data as Linha[]).filter((it) => it.nota_id === x.id)
    m.set(x.id, {
      nota_id: x.id, nome: nomeDaNota({ ...x, itens }),
      ...(x.tipo === 'texto' ? { texto: x.texto } : { itens: itens.map((it) => (it.feito ? '[x] ' : '') + it.texto) }),
    })
  }
  return m
}

export const notas = {
  ver_notas: {
    titulo: 'Ver notas e listas',
    descricao:
      'Notas (estilo Google Keep): listas com checkbox (compras…) e notas de texto (ideias, lembretes rápidos, medidas). ' +
      'Sem nota_id/nome: lista as notas (fixadas primeiro), com busca opcional. Com nota_id ou nome: mostra a nota inteira, ' +
      'com os itens (item_id) e as tarefas ligadas. Inclui as notas que a parceria compartilhou.',
    entrada: z.object({
      nota_id: id.optional(),
      nome: z.string().trim().min(1).max(140).optional().describe('Nome da nota (título), no lugar do id.'),
      busca: z.string().trim().max(80).optional().describe('Procura no título, no texto e nos itens.'),
      arquivadas: z.boolean().default(false).describe('true = só as arquivadas.'),
    }),
    somenteLeitura: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      if (a.nota_id || a.nome) {
        const n = await acharNota(sb, a)
        if (typeof n === 'string') return erro(n)
        return ok(await notaCompleta(sb, eu, n))
      }
      const [n, i] = await Promise.all([
        sb.from('notas').select('*').eq('arquivada', a.arquivadas).order('fixada', { ascending: false }).order('updated_at', { ascending: false }).limit(200),
        sb.from('nota_itens').select('nota_id,texto,feito,ordem').order('ordem').limit(5000),
      ])
      falhou(n.error); falhou(i.error)
      const termo = a.busca ? normal(a.busca) : ''
      const lista = (n.data as Linha[]).map((x) => ({ ...x, itens: (i.data as Linha[]).filter((it) => it.nota_id === x.id) }))
        .filter((x) => !termo || normal([x.titulo, x.texto, ...x.itens.map((it: Linha) => it.texto)].join('\n')).includes(termo))
      return ok({
        notas: lista.map((x) => ({
          nota_id: x.id, nome: nomeDaNota(x), tipo: x.tipo,
          ...(x.tipo === 'lista'
            ? { faltam: x.itens.filter((it: Linha) => !it.feito).map((it: Linha) => it.texto), marcados: x.itens.filter((it: Linha) => it.feito).length }
            : { texto: x.texto.length > 200 ? x.texto.slice(0, 199) + '…' : x.texto }),
          fixada: x.fixada, compartilhada: x.compartilhada, minha: x.user_id === eu,
        })),
      })
    },
  },

  nota: {
    titulo: 'Criar, editar ou apagar nota',
    descricao:
      '"criar" uma nota de texto (tipo texto, com texto) ou uma lista (tipo lista, com itens). "editar" muda título, texto, cor, ' +
      'fixada ou compartilhada (compartilhar com a parceria: só quem criou liga ou desliga). "arquivar"/"desarquivar". ' +
      '"apagar" (só quem criou; as tarefas ligadas ficam sem nota; confirme com a pessoa antes). ' +
      'Para mexer nos itens de uma lista use itens_da_nota.',
    entrada: z.object({
      acao: z.enum(['criar', 'editar', 'arquivar', 'desarquivar', 'apagar']),
      nota_id: id.optional(),
      nome: z.string().trim().min(1).max(140).optional().describe('Para achar a nota pelo nome, no lugar do id.'),
      tipo: z.enum(['texto', 'lista']).optional().describe('Ao criar. Padrão: lista se vierem itens, senão texto.'),
      titulo: z.string().max(140).optional(),
      texto: z.string().max(20000).optional().describe('Nota de texto.'),
      itens: z.array(z.string().trim().min(1).max(500)).max(200).optional().describe('Lista: um item por posição.'),
      cor: COR.optional().describe('#RRGGBB ou null (sem cor).'),
      fixada: z.boolean().optional(),
      compartilhada: z.boolean().optional().describe('Compartilhar com a parceria.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      if (a.acao === 'criar') {
        const tipo = a.tipo ?? (a.itens?.length ? 'lista' : 'texto')
        if (!a.titulo?.trim() && !a.texto?.trim() && !a.itens?.length) return erro('Nota vazia: mande título, texto ou itens.')
        const r = await sb.from('notas').insert({
          tipo, titulo: a.titulo?.trim() ?? '', texto: tipo === 'texto' ? a.texto ?? '' : '',
          ...(a.cor !== undefined ? { cor: a.cor } : {}), ...(a.fixada !== undefined ? { fixada: a.fixada } : {}),
          ...(a.compartilhada !== undefined ? { compartilhada: a.compartilhada } : {}),
        }).select('*').single()
        falhou(r.error)
        if (tipo === 'lista' && a.itens?.length) {
          const ri = await sb.from('nota_itens').insert(a.itens.map((t: string, k: number) => ({ nota_id: r.data.id, texto: t, ordem: k })))
          if (ri.error) { await sb.from('notas').delete().eq('id', r.data.id); falhou(ri.error) }
        }
        return ok({ criada: 'nota', ...(await notaCompleta(sb, eu, r.data)) })
      }
      const n = await acharNota(sb, a)
      if (typeof n === 'string') return erro(n)
      if (a.acao === 'apagar') {
        if (n.user_id !== eu) return erro('Só quem criou a nota pode apagar.')
        falhou((await sb.from('notas').delete().eq('id', n.id)).error)
        return ok({ apagada: 'nota', nome: nomeDaNota(n) })
      }
      const c: Record<string, unknown> = {}
      if (a.acao === 'arquivar' || a.acao === 'desarquivar') c.arquivada = a.acao === 'arquivar'
      else {
        for (const k of ['titulo', 'cor', 'fixada'] as const) if (a[k] !== undefined) c[k] = a[k]
        if (a.texto !== undefined) {
          if (n.tipo === 'lista') return erro('Essa nota é lista: mude os itens com itens_da_nota.')
          c.texto = a.texto
        }
        if (a.compartilhada !== undefined && a.compartilhada !== n.compartilhada) {
          if (n.user_id !== eu) return erro('Só quem criou a nota pode mudar o compartilhamento.')
          c.compartilhada = a.compartilhada
        }
        if (a.itens) return erro('Para itens use itens_da_nota.')
      }
      if (!Object.keys(c).length) return erro('Nada para mudar.')
      const r = await sb.from('notas').update(c).eq('id', n.id).select('*').single()
      falhou(r.error)
      return ok({ editada: 'nota', ...(await notaCompleta(sb, eu, r.data)) })
    },
  },

  itens_da_nota: {
    titulo: 'Itens de uma lista',
    descricao:
      'Mexe nos itens de uma lista (ex.: "põe leite na lista de compras"): "adicionar" (itens), "marcar" ou "desmarcar" ' +
      '(item pelo item_id ou pelo texto), "editar" (novo_texto), "apagar", "limpar_marcados" (tira todos os marcados). ' +
      'Ache a lista pelo nota_id ou pelo nome. Só listas têm itens (nota de texto se edita com a ferramenta nota).',
    entrada: z.object({
      acao: z.enum(['adicionar', 'marcar', 'desmarcar', 'editar', 'apagar', 'limpar_marcados']),
      nota_id: id.optional(),
      nome: z.string().trim().min(1).max(140).optional().describe('Nome da lista, no lugar do id.'),
      itens: z.array(z.string().trim().min(1).max(500)).max(100).optional().describe('Para adicionar.'),
      item: z.string().trim().min(1).max(500).optional().describe('item_id ou o texto do item (marcar, desmarcar, editar, apagar).'),
      novo_texto: z.string().trim().min(1).max(500).optional().describe('Para editar.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any): Promise<Resposta> {
      const n = await acharNota(sb, a)
      if (typeof n === 'string') return erro(n)
      if (n.tipo !== 'lista') return erro(`"${nomeDaNota(n)}" é nota de texto, não lista. Edite o texto com a ferramenta nota.`)
      let itens = await itensDa(sb, n.id)
      const resposta = (extra: Record<string, unknown>) => ok({
        lista: nomeDaNota({ ...n, itens }), nota_id: n.id, ...extra,
        faltam: itens.filter((i) => !i.feito).map((i) => i.texto), marcados: itens.filter((i) => i.feito).length,
      })
      if (a.acao === 'adicionar') {
        if (!a.itens?.length) return erro('Diga os itens.')
        const base = itens.length ? Math.max(...itens.map((i) => i.ordem)) + 1 : 0
        const r = await sb.from('nota_itens').insert(a.itens.map((t: string, k: number) => ({ nota_id: n.id, texto: t, ordem: base + k })))
          .select('id,texto,feito,ordem')
        falhou(r.error)
        itens = [...itens, ...r.data]
        return resposta({ adicionados: a.itens })
      }
      if (a.acao === 'limpar_marcados') {
        falhou((await sb.from('nota_itens').delete().eq('nota_id', n.id).eq('feito', true)).error)
        const tirados = itens.filter((i) => i.feito).length
        itens = itens.filter((i) => !i.feito)
        return resposta({ tirados })
      }
      if (!a.item) return erro('Diga o item (item_id ou texto).')
      const it = acharItem(itens, a.item)
      if (!it) return erro(`Não achei "${a.item}" na lista.`)
      if (a.acao === 'apagar') {
        falhou((await sb.from('nota_itens').delete().eq('id', it.id)).error)
        itens = itens.filter((i) => i.id !== it.id)
        return resposta({ apagado: it.texto })
      }
      const c = a.acao === 'editar' ? (a.novo_texto ? { texto: a.novo_texto } : null) : { feito: a.acao === 'marcar' }
      if (!c) return erro('Diga o novo_texto.')
      falhou((await sb.from('nota_itens').update(c).eq('id', it.id)).error)
      itens = itens.map((i) => (i.id === it.id ? { ...i, ...c } : i))
      return resposta({ item: it.texto, ...c })
    },
  },

  ligar_nota: {
    titulo: 'Ligar nota a uma tarefa',
    descricao:
      'Liga uma nota a uma tarefa (ex.: as medidas da prateleira na tarefa "colocar prateleira"); nota_id null (ou soltar) solta. ' +
      'Cada tarefa tem no máximo uma nota; uma nota pode estar em várias tarefas. Depois disso, ver_tarefa e ver_dia já trazem a nota. ' +
      'Para criar uma tarefa já ligada, use criar_tarefa com nota_id.',
    entrada: z.object({
      tarefa_id: id,
      nota_id: id.nullable().optional(),
      nome: z.string().trim().min(1).max(140).optional().describe('Nome da nota, no lugar do id.'),
      soltar: z.boolean().optional().describe('true = tira a nota da tarefa.'),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      let notaId: string | null = null
      let nome: string | null = null
      if (!a.soltar && a.nota_id !== null) {
        const n = await acharNota(sb, a)
        if (typeof n === 'string') return erro(n)
        notaId = n.id; nome = nomeDaNota(n)
      }
      const r = await sb.from('tarefas').update({ nota_id: notaId }).eq('user_id', eu).eq('id', a.tarefa_id).select('titulo')
      falhou(r.error)
      if (!r.data.length) return erro('Tarefa não encontrada.')
      return ok({ tarefa: r.data[0].titulo, nota: nome, ligada: !!notaId })
    },
  },
}
