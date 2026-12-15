// Lote 3: passo a passo das tarefas, etiquetas, escudo, recompensas e o herói.
// Lote 4: agenda do casal (passar evento para o par) e o link do print do dia.
import { z } from 'npm:zod@^4.3.6'
import { type Cliente, type Resposta, erro, falhou, hhmm, id, ok, peso } from './comum.ts'
import { diaEm, somarDias, diaDaSemana } from './datas.ts'
import { notasDasTarefas } from './notas.ts'

// ---------- regras copiadas do app (src/lib/game.ts e src/lib/motor.ts) ----------
/** XP para passar do nível n para o n+1 (game.ts). */
const xpParaProximo = (nivel: number) => 100 + (nivel - 1) * 50
export function nivelDe(xpTotal: number) {
  let nivel = 1, resto = xpTotal
  while (resto >= xpParaProximo(nivel)) { resto -= xpParaProximo(nivel); nivel++ }
  return { nivel, xp_no_nivel: resto, xp_para_o_proximo: xpParaProximo(nivel) }
}

/**
 * Escudos disponíveis agora (motor.ts, escudosAgora): começa com 1, ganha +1 toda segunda (até 2),
 * cada dia de escudo gasta 1. Janela de 8 semanas para trás. Hoje só conta se já está ligado.
 */
export function escudosAgora(escudos: Set<string>, hoje: string) {
  const conta = (ate: string) => {
    let saldo = 1, primeiro = true
    for (let d = somarDias(hoje, -56); d <= ate; d = somarDias(d, 1)) {
      if (!primeiro && diaDaSemana(d) === 1) saldo = Math.min(2, saldo + 1)
      primeiro = false
      if (escudos.has(d) && saldo > 0) saldo--
    }
    return saldo
  }
  return { saldo: escudos.has(hoje) ? conta(hoje) : conta(somarDias(hoje, -1)), ativo: escudos.has(hoje) }
}

/** Segunda-feira da semana de `dia` (recompensas.ts, inicioPeriodo). */
const inicioSemana = (dia: string) => somarDias(dia, -((diaDaSemana(dia) + 6) % 7))
const inicioPeriodo = (periodo: 'semana' | 'mes', dia: string) => (periodo === 'semana' ? inicioSemana(dia) : dia.slice(0, 8) + '01')

const SITE = 'https://app-gamificacao.vercel.app'
const OPCOES_LINK = ['eventos', 'habitos', 'tarefas', 'lembretes', 'remedios', 'contas', 'amanha'] as const

// deno-lint-ignore no-explicit-any
const passoVisto = (p: any) => ({ passo_id: p.id, titulo: p.titulo, peso: p.peso, intervalo_min: p.intervalo_min, feito: !!p.feito_em })

async function passosDa(sb: Cliente, eu: string, tarefa: string) {
  const r = await sb.from('tarefa_passos').select('id,titulo,peso,intervalo_min,ordem,feito_em').eq('user_id', eu).eq('tarefa_id', tarefa).order('ordem')
  falhou(r.error)
  // deno-lint-ignore no-explicit-any
  return r.data as any[]
}

export const mais = {
  ver_tarefa: {
    titulo: 'Ver tarefa',
    descricao: 'Mostra uma tarefa completa: observação, etiqueta, repetição, o passo a passo (com os ids dos passos) e a nota ligada (texto ou itens da lista).',
    entrada: z.object({ id }),
    somenteLeitura: true,
    async rodar(sb: Cliente, a: { id: string }, eu: string): Promise<Resposta> {
      const t = await sb.from('tarefas').select('id,titulo,data_limite,hora,duracao_min,prazo,prioridade,peso,energia,notas,repete,repete_dias,concluida_em,etiqueta_id,nota_id')
        .eq('user_id', eu).eq('id', a.id).maybeSingle()
      falhou(t.error)
      if (!t.data) return erro('Tarefa não encontrada.')
      const [ps, et, nt] = await Promise.all([
        passosDa(sb, eu, a.id),
        t.data.etiqueta_id ? sb.from('etiquetas').select('nome').eq('id', t.data.etiqueta_id).maybeSingle() : { data: null },
        notasDasTarefas(sb, [t.data.nota_id]),
      ])
      const { etiqueta_id: _e, nota_id, concluida_em, hora, ...resto } = t.data
      return ok({
        ...resto, hora: hhmm(hora), feita: !!concluida_em, etiqueta: et.data?.nome ?? null, passos: ps.map(passoVisto),
        nota: nota_id ? nt.get(nota_id) ?? null : null,
      })
    },
  },

  marcar_passo: {
    titulo: 'Marcar passo da tarefa',
    descricao:
      'Marca (feito = true) ou desmarca um passo do passo a passo. Marcar o último que falta conclui a tarefa (e dá o XP); ' +
      'desmarcar um passo de tarefa concluída a reabre. Use o passo_id de ver_tarefa.',
    entrada: z.object({ passo_id: id, feito: z.boolean().default(true) }),
    idempotente: true,
    async rodar(sb: Cliente, a: { passo_id: string; feito: boolean }, eu: string): Promise<Resposta> {
      const p = await sb.from('tarefa_passos').select('titulo,feito_em,tarefa_id').eq('user_id', eu).eq('id', a.passo_id).maybeSingle()
      falhou(p.error)
      if (!p.data) return erro('Passo não encontrado.')
      if (!!p.data.feito_em === a.feito) return ok({ passo: p.data.titulo, feito: a.feito, ja_estava: true })
      falhou((await sb.rpc('alternar_passo', { p_passo: a.passo_id })).error)
      const t = await sb.from('tarefas').select('titulo,concluida_em').eq('id', p.data.tarefa_id).single()
      const ps = await passosDa(sb, eu, p.data.tarefa_id)
      return ok({ passo: p.data.titulo, feito: a.feito, tarefa: t.data?.titulo, tarefa_concluida: !!t.data?.concluida_em, faltam: ps.filter((x) => !x.feito_em).length })
    },
  },

  editar_passos: {
    titulo: 'Adicionar, editar ou apagar passo',
    descricao:
      'Muda o passo a passo de uma tarefa: "adicionar" (no fim, ou em posicao), "editar" (título, peso, alarme, posição) ou "apagar". ' +
      'O peso da tarefa passa a ser o maior entre os passos, como no app.',
    entrada: z.object({
      tarefa_id: id,
      acao: z.enum(['adicionar', 'editar', 'apagar']),
      passo_id: id.optional().describe('Para editar ou apagar.'),
      titulo: z.string().trim().min(1).max(140).optional(),
      peso: peso.optional(),
      intervalo_min: z.number().int().min(0).max(1440).nullable().optional()
        .describe('Alarme: minutos depois de concluir o passo anterior. null tira.'),
      posicao: z.number().int().min(1).max(50).optional().describe('1 = primeiro.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const t = await sb.from('tarefas').select('titulo,concluida_em').eq('user_id', eu).eq('id', a.tarefa_id).maybeSingle()
      falhou(t.error)
      if (!t.data) return erro('Tarefa não encontrada.')
      let ps = await passosDa(sb, eu, a.tarefa_id)
      if (a.acao !== 'adicionar' && !ps.some((p) => p.id === a.passo_id)) return erro('Passo não encontrado nessa tarefa. Use o passo_id de ver_tarefa.')
      if (a.acao === 'adicionar') {
        if (!a.titulo) return erro('Diga o título do passo.')
        if (ps.length >= 20) return erro('Uma tarefa tem no máximo 20 passos.')
        const r = await sb.from('tarefa_passos').insert({
          tarefa_id: a.tarefa_id, ordem: ps.length, titulo: a.titulo, peso: a.peso ?? 2, intervalo_min: a.intervalo_min ?? null,
          feito_em: t.data.concluida_em ?? null, // tarefa já feita: o passo novo entra feito (igual ao app)
        }).select('id,titulo,peso,intervalo_min,ordem,feito_em').single()
        falhou(r.error)
        ps = [...ps, r.data]
        a.passo_id = r.data.id
      } else if (a.acao === 'apagar') {
        falhou((await sb.from('tarefa_passos').delete().eq('user_id', eu).eq('id', a.passo_id)).error)
        ps = ps.filter((p) => p.id !== a.passo_id)
      } else {
        const c: Record<string, unknown> = {}
        for (const k of ['titulo', 'peso', 'intervalo_min'] as const) if (a[k] !== undefined) c[k] = a[k]
        if (!Object.keys(c).length && !a.posicao) return erro('Nada para mudar.')
        if (Object.keys(c).length) falhou((await sb.from('tarefa_passos').update(c).eq('user_id', eu).eq('id', a.passo_id)).error)
        ps = ps.map((p) => (p.id === a.passo_id ? { ...p, ...c } : p))
      }
      if (a.posicao && a.acao !== 'apagar') {
        const eleIdx = ps.findIndex((p) => p.id === a.passo_id)
        const [ele] = ps.splice(eleIdx, 1)
        ps.splice(Math.min(a.posicao - 1, ps.length), 0, ele)
      }
      // Regrava a ordem (0, 1, 2…) e o peso da tarefa.
      await Promise.all(ps.map((p, i) => (p.ordem === i ? null : sb.from('tarefa_passos').update({ ordem: i }).eq('id', p.id))))
      if (ps.length) falhou((await sb.from('tarefas').update({ peso: Math.max(...ps.map((p) => p.peso)) }).eq('id', a.tarefa_id)).error)
      return ok({ tarefa: t.data.titulo, acao: a.acao, passos: ps.map(passoVisto) })
    },
  },

  etiquetas: {
    titulo: 'Etiquetas das tarefas',
    descricao:
      'Etiquetas (pastas) das tarefas: "listar", "criar", "renomear", "apagar" (as tarefas ficam sem etiqueta), ' +
      '"aplicar" numa tarefa ou "tirar" de uma tarefa. Cada tarefa tem no máximo uma etiqueta.',
    entrada: z.object({
      acao: z.enum(['listar', 'criar', 'renomear', 'apagar', 'aplicar', 'tirar']),
      etiqueta_id: id.optional(),
      nome: z.string().trim().min(1).max(30).optional().describe('Para criar ou renomear; para aplicar, pode usar o nome no lugar do id.'),
      cor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('Cor em #RRGGBB (opcional).'),
      tarefa_id: id.optional().describe('Para aplicar ou tirar.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const l = await sb.from('etiquetas').select('id,nome,cor,ordem').eq('user_id', eu).order('ordem').order('nome')
      falhou(l.error)
      // deno-lint-ignore no-explicit-any
      const lista = l.data as any[]
      const achar = () => lista.find((e) => e.id === a.etiqueta_id || (!a.etiqueta_id && a.nome && e.nome.toLowerCase() === a.nome.toLowerCase()))
      if (a.acao === 'listar') return ok({ etiquetas: lista.map((e) => ({ id: e.id, nome: e.nome, cor: e.cor })) })
      if (a.acao === 'criar') {
        if (!a.nome) return erro('Diga o nome.')
        if (lista.some((e) => e.nome.toLowerCase() === a.nome.toLowerCase())) return ok({ ja_existe: a.nome })
        const r = await sb.from('etiquetas').insert({ nome: a.nome, ordem: lista.length, ...(a.cor ? { cor: a.cor } : {}) }).select('id').single()
        falhou(r.error)
        return ok({ criada: 'etiqueta', id: r.data.id, nome: a.nome })
      }
      if (a.acao === 'tirar') {
        if (!a.tarefa_id) return erro('Diga a tarefa.')
        const r = await sb.from('tarefas').update({ etiqueta_id: null }).eq('user_id', eu).eq('id', a.tarefa_id).select('titulo')
        falhou(r.error)
        return r.data.length ? ok({ tarefa: r.data[0].titulo, etiqueta: null }) : erro('Tarefa não encontrada.')
      }
      const e = achar()
      if (!e) return erro('Etiqueta não encontrada. Use "listar".')
      if (a.acao === 'renomear') {
        if (!a.nome && !a.cor) return erro('Diga o novo nome ou a cor.')
        if (a.nome && lista.some((x) => x.id !== e.id && x.nome.toLowerCase() === a.nome.toLowerCase())) return erro(`Já existe a etiqueta "${a.nome}".`)
        falhou((await sb.from('etiquetas').update({ ...(a.nome ? { nome: a.nome } : {}), ...(a.cor ? { cor: a.cor } : {}) }).eq('id', e.id)).error)
        return ok({ etiqueta: a.nome ?? e.nome, atualizada: true })
      }
      if (a.acao === 'apagar') {
        falhou((await sb.from('etiquetas').delete().eq('user_id', eu).eq('id', e.id)).error)
        return ok({ apagada: 'etiqueta', nome: e.nome })
      }
      // aplicar
      if (!a.tarefa_id) return erro('Diga a tarefa.')
      const r = await sb.from('tarefas').update({ etiqueta_id: e.id }).eq('user_id', eu).eq('id', a.tarefa_id).select('titulo')
      falhou(r.error)
      return r.data.length ? ok({ tarefa: r.data[0].titulo, etiqueta: e.nome }) : erro('Tarefa não encontrada.')
    },
  },

  escudo: {
    titulo: 'Escudo do dia (folga)',
    descricao:
      'Escudo = dia de folga: o dia não conta, nada tira energia e a sequência fica protegida. Ganha 1 toda segunda (guarda até 2). ' +
      '"ver" mostra o saldo, "ligar" usa um escudo hoje, "desligar" devolve.',
    entrada: z.object({ acao: z.enum(['ver', 'ligar', 'desligar']) }),
    idempotente: true,
    async rodar(sb: Cliente, a: { acao: 'ver' | 'ligar' | 'desligar' }, eu: string): Promise<Resposta> {
      const hoje = diaEm()
      const r = await sb.from('escudos').select('dia').eq('user_id', eu).gte('dia', somarDias(hoje, -60))
      falhou(r.error)
      const dias = new Set<string>(r.data.map((x: { dia: string }) => x.dia))
      const antes = escudosAgora(dias, hoje)
      if (a.acao === 'ver') return ok({ hoje, escudo_ligado_hoje: antes.ativo, escudos_disponiveis: antes.saldo })
      if (a.acao === 'ligar') {
        if (antes.ativo) return ok({ escudo_ligado_hoje: true, ja_estava: true })
        if (antes.saldo < 1) return erro('Sem escudo agora. Ganha 1 toda segunda (guarda até 2).')
        falhou((await sb.from('escudos').insert({ dia: hoje })).error)
        dias.add(hoje)
        return ok({ escudo_ligado_hoje: true, escudos_restantes: escudosAgora(dias, hoje).saldo })
      }
      if (!antes.ativo) return ok({ escudo_ligado_hoje: false, ja_estava: true })
      falhou((await sb.from('escudos').delete().eq('user_id', eu).eq('dia', hoje)).error)
      return ok({ escudo_ligado_hoje: false, aviso: 'Hoje volta a contar normalmente.' })
    },
  },

  ver_recompensas: {
    titulo: 'Ver recompensas',
    descricao: 'Mostra as recompensas da semana e do mês atuais (degraus, meta de XP, se já foram resgatadas) e as ideias guardadas.',
    entrada: z.object({}),
    somenteLeitura: true,
    async rodar(sb: Cliente, _a: unknown, eu: string): Promise<Resposta> {
      const hoje = diaEm()
      const sem = inicioPeriodo('semana', hoje), mes = inicioPeriodo('mes', hoje)
      const [m, i] = await Promise.all([
        sb.from('metas_recompensa').select('id,periodo,inicio,nivel,titulo,meta_xp,resgatada_em').eq('user_id', eu).in('inicio', [sem, mes]).order('nivel'),
        sb.from('recompensa_ideias').select('id,titulo').eq('user_id', eu).order('created_at'),
      ])
      for (const r of [m, i]) falhou(r.error)
      // deno-lint-ignore no-explicit-any
      const v = (x: any) => ({ id: x.id, nivel: x.nivel, titulo: x.titulo, meta_xp: x.meta_xp, resgatada: !!x.resgatada_em })
      return ok({
        // deno-lint-ignore no-explicit-any
        semana: { inicio: sem, degraus: m.data.filter((x: any) => x.periodo === 'semana' && x.inicio === sem).map(v) },
        // deno-lint-ignore no-explicit-any
        mes: { inicio: mes, degraus: m.data.filter((x: any) => x.periodo === 'mes' && x.inicio === mes).map(v), regra: 'degrau N = N semanas boas no mês' },
        ideias: i.data,
      })
    },
  },

  recompensa: {
    titulo: 'Definir, resgatar ou apagar recompensa',
    descricao:
      'Recompensas em degraus: semana (degraus 1 a 3, cada um com meta de XP) e mês (degraus 1 a 4 = semanas boas). ' +
      '"definir" cria ou troca o degrau do período atual; "resgatar" marca que a pessoa já pegou o prêmio (só quando ela disser que bateu a meta); ' +
      '"apagar" tira um degrau não resgatado. Ideias: "guardar_ideia" e "apagar_ideia".',
    entrada: z.object({
      acao: z.enum(['definir', 'resgatar', 'apagar', 'guardar_ideia', 'apagar_ideia']),
      periodo: z.enum(['semana', 'mes']).optional(),
      nivel: z.number().int().min(1).max(4).optional(),
      titulo: z.string().trim().min(1).max(120).optional(),
      meta_xp: z.number().int().min(1).max(100000).optional().describe('Só na semana.'),
      id: id.optional().describe('Para resgatar/apagar (de ver_recompensas) ou apagar_ideia.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      if (a.acao === 'guardar_ideia') {
        if (!a.titulo) return erro('Diga a ideia.')
        falhou((await sb.from('recompensa_ideias').insert({ titulo: a.titulo })).error)
        return ok({ ideia_guardada: a.titulo })
      }
      if (a.acao === 'apagar_ideia') {
        const r = await sb.from('recompensa_ideias').delete().eq('user_id', eu).eq('id', a.id).select('titulo')
        falhou(r.error)
        return r.data?.length ? ok({ ideia_apagada: r.data[0].titulo }) : erro('Ideia não encontrada.')
      }
      if (a.acao === 'definir') {
        if (!a.periodo || !a.nivel || !a.titulo) return erro('Diga período, degrau (nivel) e o prêmio (titulo).')
        if (a.periodo === 'semana' && (a.nivel > 3 || !a.meta_xp)) return erro('Na semana: degrau 1 a 3, com meta_xp.')
        const inicio = inicioPeriodo(a.periodo, diaEm())
        const r = await sb.from('metas_recompensa').upsert(
          { periodo: a.periodo, inicio, nivel: a.nivel, titulo: a.titulo, meta_xp: a.periodo === 'semana' ? a.meta_xp : null },
          { onConflict: 'user_id,periodo,inicio,nivel' },
        ).select('id').single()
        falhou(r.error)
        return ok({ recompensa_definida: a.titulo, periodo: a.periodo, inicio, nivel: a.nivel, id: r.data.id })
      }
      if (!a.id) return erro('Diga o id (de ver_recompensas).')
      if (a.acao === 'resgatar') {
        const r = await sb.from('metas_recompensa').update({ resgatada_em: new Date().toISOString() }).eq('user_id', eu).eq('id', a.id).is('resgatada_em', null).select('titulo')
        falhou(r.error)
        return r.data?.length ? ok({ resgatada: r.data[0].titulo }) : erro('Não achei essa recompensa, ou ela já foi resgatada.')
      }
      const r = await sb.from('metas_recompensa').delete().eq('user_id', eu).eq('id', a.id).is('resgatada_em', null).select('titulo')
      falhou(r.error)
      return r.data?.length ? ok({ apagada: r.data[0].titulo }) : erro('Não achei essa recompensa (as já resgatadas ficam no histórico).')
    },
  },

  ver_heroi: {
    titulo: 'Ver o herói',
    descricao: 'Mostra o herói da pessoa: nome, classe, XP total, nível e escudos disponíveis.',
    entrada: z.object({}),
    somenteLeitura: true,
    async rodar(sb: Cliente, _a: unknown, eu: string): Promise<Resposta> {
      const hoje = diaEm()
      const [h, xp, es] = await Promise.all([
        sb.from('heroi').select('nome,classe').eq('user_id', eu).maybeSingle(),
        sb.rpc('xp_total'),
        sb.from('escudos').select('dia').eq('user_id', eu).gte('dia', somarDias(hoje, -60)),
      ])
      for (const r of [h, xp, es]) falhou(r.error)
      const total = (xp.data as number) ?? 0
      const e = escudosAgora(new Set(es.data.map((x: { dia: string }) => x.dia)), hoje)
      return ok({ nome: h.data?.nome ?? null, classe: h.data?.classe ?? null, xp_total: total, ...nivelDe(total), escudos_disponiveis: e.saldo, escudo_ligado_hoje: e.ativo })
    },
  },

  // ---------- Lote 4: agenda do casal e link ----------
  passar_evento: {
    titulo: 'Passar evento para o par',
    descricao:
      'Na agenda do casal: passa um evento seu para a outra pessoa (ou um dela para você), como o botão ↔ do app. ' +
      'Use o id de ver_dia ou buscar. Precisa de agenda compartilhada aceita.',
    entrada: z.object({ id }),
    async rodar(sb: Cliente, a: { id: string }, eu: string): Promise<Resposta> {
      const p = await sb.rpc('minha_parceria')
      falhou(p.error)
      const par = p.data?.[0]
      if (!par || par.status !== 'aceita') return erro('A agenda não está compartilhada com ninguém.')
      const e = await sb.from('compromissos').select('titulo,user_id').eq('id', a.id).maybeSingle()
      falhou(e.error)
      if (!e.data) return erro('Evento não encontrado.')
      falhou((await sb.rpc('transferir_evento', { p_compromisso: a.id })).error)
      return ok({ evento: e.data.titulo, agora_e_de: e.data.user_id === eu ? par.outro_nome : 'você' })
    },
  },

  link_do_dia: {
    titulo: 'Link do print do dia',
    descricao:
      'Link só-leitura com o "print" do dia para mandar a alguém: "ver" (mostra o link e as opções), "criar" (ou mudar opções) e "desligar" ' +
      '(quem tinha o link para de ver). O conteúdo é atualizado pelo app do celular: depois de criar, a pessoa precisa abrir o app uma vez.',
    entrada: z.object({
      acao: z.enum(['ver', 'criar', 'desligar']),
      esconder_titulos: z.boolean().optional().describe('Mostra só "Ocupado" no lugar dos nomes.'),
      incluir: z.array(z.enum(OPCOES_LINK)).optional()
        .describe('O que aparece. Padrão: eventos, hábitos, tarefas e lembretes. "amanha" inclui o dia seguinte.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const l = await sb.from('agenda_links').select('token,esconder_titulos,opcoes').eq('user_id', eu).maybeSingle()
      falhou(l.error)
      const url = (t: string) => `${SITE}/#/agenda/${t}`
      if (a.acao === 'ver') return ok(l.data ? { link: url(l.data.token), esconder_titulos: l.data.esconder_titulos, opcoes: l.data.opcoes } : { link: null })
      if (a.acao === 'desligar') {
        if (!l.data) return ok({ link: null, ja_estava_desligado: true })
        falhou((await sb.from('agenda_links').delete().eq('user_id', eu)).error)
        return ok({ link_desligado: true })
      }
      const incluir: string[] = a.incluir ?? (l.data?.opcoes ? OPCOES_LINK.filter((k) => l.data.opcoes[k]) : ['eventos', 'habitos', 'tarefas', 'lembretes'])
      const opcoes = Object.fromEntries(OPCOES_LINK.map((k) => [k, incluir.includes(k)]))
      const campos = { esconder_titulos: a.esconder_titulos ?? l.data?.esconder_titulos ?? false, opcoes }
      const r = l.data
        ? await sb.from('agenda_links').update(campos).eq('user_id', eu).select('token').single()
        : await sb.from('agenda_links').insert(campos).select('token').single()
      falhou(r.error)
      return ok({ link: url(r.data.token), ...campos, aviso: 'O print se atualiza quando o app abre no celular.' })
    },
  },
} as const

