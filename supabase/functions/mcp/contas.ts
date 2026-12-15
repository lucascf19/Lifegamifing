// Lote 2: Financeiro (contas fixas mensais), igual à aba Financeiro do app.
// As regras (vencimento em dia útil, meses que faltam, totais) são as mesmas do app:
// financeiro_regras.ts é cópia de src/lib/financeiro.ts.
import { z } from 'npm:zod@^4.3.6'
import { type Cliente, type Resposta, data, erro, falhou, id, num, ok } from './comum.ts'
import { diaEm } from './datas.ts'
import {
  type Conta, type ContaMes, type ContaParte, competenciaDe, diasAtraso, mesesFaltando, motivoAjuste, nomeMes,
  proximaCompetencia, restanteDaDivisao, situacao, valorDe, vencimento, vencimentoOriginal, visaoDoMes,
} from './financeiro_regras.ts'

const mes = z.string().regex(/^\d{4}-\d{2}$/, 'use AAAA-MM')
const comp = (m: string) => m + '-01'
const TIPOS_PADRAO = ['Casa', 'Cartão', 'Outros']
const COLS_MES = 'id,user_id,conta_id,competencia,vencimento_original,vencimento_manual,valor,pago_em,pago_por'

interface Tipo { id: string; user_id: string; nome: string; ordem: number }
interface Fin { tipos: Tipo[]; contas: (Conta & { compartilhada: boolean; notas: string | null })[]; meses: ContaMes[]; partes: ContaParte[] }

/** Carrega o Financeiro e cria os meses que faltam, como o app faz ao abrir. */
async function carregar(sb: Cliente, eu: string): Promise<Fin> {
  const hoje = diaEm()
  const [t, c, m, p] = await Promise.all([
    sb.from('conta_tipos').select('id,user_id,nome,ordem').order('ordem').order('nome'),
    sb.from('contas').select('*').order('dia_vencimento').order('nome'),
    sb.from('conta_meses').select(COLS_MES).order('competencia'),
    sb.from('conta_partes').select('id,conta_mes_id,pessoa,valor,pago_em'),
  ])
  for (const r of [t, c, m]) falhou(r.error)
  let tipos = t.data as Tipo[]
  if (!tipos.some((x) => x.user_id === eu)) {
    const r = await sb.from('conta_tipos').insert(TIPOS_PADRAO.map((nome, ordem) => ({ nome, ordem }))).select('id,user_id,nome,ordem')
    if (!r.error) tipos = [...tipos, ...r.data]
  }
  // deno-lint-ignore no-explicit-any
  const contas = (c.data as any[]).map((x) => ({ ...x, compartilhada: !!x.compartilhada, valor_padrao: num(x.valor_padrao) }))
  // deno-lint-ignore no-explicit-any
  let meses = (m.data as any[]).map((x) => ({ ...x, valor: num(x.valor) })) as ContaMes[]
  const novos = mesesFaltando(contas, meses, hoje)
  if (novos.length) {
    const r = await sb.from('conta_meses').upsert(novos, { onConflict: 'conta_id,competencia', ignoreDuplicates: true }).select(COLS_MES)
    // deno-lint-ignore no-explicit-any
    if (!r.error) meses = [...meses, ...(r.data as any[]).map((x) => ({ ...x, valor: num(x.valor) }))]
  }
  // deno-lint-ignore no-explicit-any
  const partes = p.error ? [] : (p.data as any[]).map((x) => ({ ...x, valor: num(x.valor) }))
  return { tipos, contas, meses, partes }
}

async function parceiro(sb: Cliente): Promise<{ id: string; nome: string } | null> {
  const r = await sb.rpc('minha_parceria')
  const p = r.data?.[0]
  return p && p.status === 'aceita' ? { id: p.outro_id, nome: p.outro_nome } : null
}

/** Um mês de conta como a IA vê. */
function linha(f: Fin, m: ContaMes, hoje: string, eu: string, par: { id: string; nome: string } | null) {
  const conta = f.contas.find((c) => c.id === m.conta_id)
  const v = valorDe(m, conta, f.partes)
  const venc = vencimento(m)
  const quem = (u: string | null) => (u == null ? null : u === eu ? 'eu' : u === par?.id ? par.nome : 'outra pessoa')
  const partes = f.partes.filter((p) => p.conta_mes_id === m.id)
  return {
    mes_id: m.id, conta_id: m.conta_id, conta: conta?.nome ?? '?',
    tipo: f.tipos.find((t) => t.id === conta?.tipo_id)?.nome ?? null,
    mes: nomeMes(m.competencia), vencimento: venc,
    ...(venc !== m.vencimento_original && !m.vencimento_manual ? { vencimento_cadastrado: m.vencimento_original, motivo_ajuste: motivoAjuste(m.vencimento_original) } : {}),
    valor: v.valor, valor_estimado: v.estimado, situacao: situacao(m, hoje), dias_atraso: diasAtraso(m, hoje),
    pago_em: m.pago_em, pago_por: quem(m.pago_por),
    ...(conta?.compartilhada ? { compartilhada: true, dono: quem(conta.user_id) } : {}),
    ...(partes.length ? { divisao: partes.map((p) => ({ quem: quem(p.pessoa), valor: p.valor, pago_em: p.pago_em })) } : {}),
  }
}

async function tipoPorNome(sb: Cliente, eu: string, f: Fin, nome: string | null | undefined): Promise<string | null | undefined> {
  if (nome === undefined) return undefined
  if (nome === null || !nome.trim()) return null
  const n = nome.trim()
  const meus = f.tipos.filter((t) => t.user_id === eu)
  const ja = meus.find((t) => t.nome.toLowerCase() === n.toLowerCase())
  if (ja) return ja.id
  const r = await sb.from('conta_tipos').insert({ nome: n, ordem: meus.length }).select('id').single()
  falhou(r.error)
  return r.data.id
}

const camposConta = {
  nome: z.string().trim().min(1).max(60),
  dia_vencimento: z.number().int().min(1).max(31).describe('Dia do mês (31 em mês curto vira o último dia). Cai em fim de semana/feriado bancário: vale o próximo dia útil.'),
  tipo: z.string().trim().max(30).nullable().optional().describe('Nome do tipo (ex.: Casa, Cartão). Se não existir, é criado.'),
  valor_padrao: z.number().min(0).max(9_999_999).nullable().optional().describe('Valor de todo mês (estimativa até anotar o real).'),
  notas: z.string().max(500).nullable().optional(),
  mes_inicio: mes.optional().describe('Primeiro mês, AAAA-MM. Padrão: este mês.'),
  mes_fim: mes.nullable().optional().describe('Último mês (ex.: parcelas). null = continua.'),
  compartilhada: z.boolean().optional().describe('Compartilhar com a parceria (os dois veem e pagam; só o dono apaga).'),
}

export const contas = {
  ver_contas: {
    titulo: 'Ver contas do mês',
    descricao:
      'Mostra o Financeiro de um mês: contas atrasadas (de qualquer mês), próximas e pagas, com valor, vencimento (já no dia útil), ' +
      'quem pagou e os totais. Use o mes_id para pagar ou ajustar. Também lista os tipos de conta.',
    entrada: z.object({ mes: mes.optional().describe('AAAA-MM. Padrão: este mês.') }),
    somenteLeitura: true,
    async rodar(sb: Cliente, a: { mes?: string }, eu: string): Promise<Resposta> {
      const hoje = diaEm()
      const competencia = a.mes ? comp(a.mes) : competenciaDe(hoje)
      if (competencia > proximaCompetencia(competenciaDe(hoje))) return erro('Só dá para ver até o mês que vem.')
      const [f, par] = await Promise.all([carregar(sb, eu), parceiro(sb)])
      const v = visaoDoMes(f.meses, f.contas, competencia, hoje, f.partes)
      const l = (m: ContaMes) => linha(f, m, hoje, eu, par)
      return ok({
        mes: nomeMes(competencia), hoje,
        atrasadas: v.atrasadas.map(l), proximas: v.proximas.map(l), pagas: v.pagas.map(l),
        total_pago: v.totalPago, total_em_aberto: v.totalAberto, aberto_tem_estimativa: v.abertoEstimado, contas_sem_valor: v.semValor,
        tipos: f.tipos.filter((t) => t.user_id === eu).map((t) => ({ id: t.id, nome: t.nome })),
        contas_cadastradas: f.contas.map((c) => ({
          conta_id: c.id, nome: c.nome, dia_vencimento: c.dia_vencimento, valor_padrao: c.valor_padrao, ativa: c.ativa,
          tipo: f.tipos.find((t) => t.id === c.tipo_id)?.nome ?? null, mes_inicio: c.mes_inicio.slice(0, 7), mes_fim: c.mes_fim?.slice(0, 7) ?? null,
          compartilhada: c.compartilhada, minha: c.user_id === eu,
        })),
      })
    },
  },

  pagar_conta: {
    titulo: 'Marcar conta como paga',
    descricao:
      'Marca (pago = true) ou desmarca (pago = false) o pagamento de uma conta num mês, com o mes_id de ver_contas. ' +
      'Pode anotar o valor pago junto. Em conta dividida, marca a parte de quem pagou ("eu" ou "parceiro").',
    entrada: z.object({
      mes_id: id,
      pago: z.boolean().default(true),
      valor: z.number().min(0).max(9_999_999).optional().describe('Valor pago (anota no mês; em conta dividida, na parte).'),
      quem: z.enum(['eu', 'parceiro']).default('eu').describe('Só em conta dividida: de quem é a parte.'),
      pago_em: data.optional().describe('Dia do pagamento. Padrão: hoje.'),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const hoje = diaEm()
      if (a.pago_em && a.pago_em > hoje) return erro('Não dá para pagar no futuro.')
      const m = await sb.from('conta_meses').select('id,competencia,pago_em,conta_id').eq('id', a.mes_id).maybeSingle()
      falhou(m.error)
      if (!m.data) return erro('Mês de conta não encontrado. Use o mes_id de ver_contas.')
      const c = await sb.from('contas').select('nome').eq('id', m.data.conta_id).maybeSingle()
      const nome = c.data?.nome ?? 'conta'
      const quando = a.pago ? (a.pago_em ?? hoje) : null
      const ps = await sb.from('conta_partes').select('id,pessoa').eq('conta_mes_id', a.mes_id)
      if (!ps.error && ps.data.length) {
        const par = await parceiro(sb)
        const pessoa = a.quem === 'eu' ? eu : par?.id
        const parte = ps.data.find((p: { pessoa: string }) => p.pessoa === pessoa)
        if (!parte) return erro(`Essa conta é dividida e não tem parte de ${a.quem === 'eu' ? 'você' : 'parceiro'}.`)
        falhou((await sb.from('conta_partes').update({ pago_em: quando, ...(a.valor != null ? { valor: a.valor } : {}) }).eq('id', parte.id)).error)
        const depois = await sb.from('conta_meses').select('pago_em').eq('id', a.mes_id).single()
        return ok({ conta: nome, mes: nomeMes(m.data.competencia), parte: a.quem, parte_paga: a.pago, conta_inteira_paga: !!depois.data?.pago_em })
      }
      if (!!m.data.pago_em === a.pago && a.valor == null) return ok({ conta: nome, mes: nomeMes(m.data.competencia), pago: a.pago, ja_estava: true })
      const campos: Record<string, unknown> = { pago_em: quando }
      if (a.valor != null) campos.valor = a.valor
      const r = await sb.from('conta_meses').update(campos).eq('id', a.mes_id).select('valor').single()
      falhou(r.error)
      return ok({ conta: nome, mes: nomeMes(m.data.competencia), pago: a.pago, pago_em: quando, valor: num(r.data.valor), ...(a.pago && r.data.valor == null ? { dica: 'Sem valor anotado: pergunte quanto foi.' } : {}) })
    },
  },

  ajustar_mes_conta: {
    titulo: 'Ajustar conta num mês',
    descricao:
      'Muda só um mês de uma conta: valor (o real daquele mês) e/ou vencimento (data corrigida à mão). null tira o ajuste. ' +
      'Para dividir o mês com a parceria, mande divisao (cada um com seu valor); divisao vazia tira a divisão. ' +
      'Dividindo entre as 2 pessoas, basta o valor de uma: a outra fica com o restante do total (valor do mês, ou o de costume), igual ao app.',
    entrada: z.object({
      mes_id: id,
      valor: z.number().min(0).max(9_999_999).nullable().optional(),
      vencimento: data.nullable().optional(),
      divisao: z.array(z.object({
        quem: z.enum(['eu', 'parceiro']),
        valor: z.number().min(0).max(9_999_999).nullable().optional(),
        pago_em: data.nullable().optional(),
      })).max(2).optional(),
    }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const m = await sb.from('conta_meses').select('id,competencia,pago_em,conta_id,valor').eq('id', a.mes_id).maybeSingle()
      falhou(m.error)
      if (!m.data) return erro('Mês de conta não encontrado. Use o mes_id de ver_contas.')
      if (a.vencimento && a.vencimento.slice(0, 7) !== m.data.competencia.slice(0, 7)) return erro('O vencimento ajustado tem que ser no mesmo mês da conta.')
      const campos: Record<string, unknown> = {}
      if (a.valor !== undefined) campos.valor = a.valor
      if (a.vencimento !== undefined) campos.vencimento_manual = a.vencimento
      if (!Object.keys(campos).length && a.divisao === undefined) return erro('Nada para mudar.')
      if (Object.keys(campos).length) falhou((await sb.from('conta_meses').update(campos).eq('id', a.mes_id)).error)
      if (a.divisao !== undefined) {
        const par = await parceiro(sb)
        // deno-lint-ignore no-explicit-any
        if (a.divisao.some((p: any) => p.quem === 'parceiro') && !par) return erro('Você não tem parceria aceita para dividir.')
        // deno-lint-ignore no-explicit-any
        const novas = a.divisao.map((p: any) => ({ conta_mes_id: a.mes_id, pessoa: p.quem === 'eu' ? eu : par!.id, valor: p.valor ?? null, pago_em: p.pago_em ?? null }))
        // Duas pessoas e só uma com valor: a outra fica com o restante do total (como no app).
        // deno-lint-ignore no-explicit-any
        const semValor = novas.filter((n: any) => n.valor == null)
        if (novas.length === 2 && semValor.length === 1) {
          const conta = await sb.from('contas').select('valor_padrao').eq('id', m.data.conta_id).maybeSingle()
          falhou(conta.error)
          const total = a.valor !== undefined ? a.valor : (num(m.data.valor) ?? num(conta.data?.valor_padrao))
          // deno-lint-ignore no-explicit-any
          semValor[0].valor = restanteDaDivisao(total, novas.find((n: any) => n.valor != null)!.valor)
        }
        const antes = await sb.from('conta_partes').select('id,pessoa').eq('conta_mes_id', a.mes_id)
        falhou(antes.error)
        // deno-lint-ignore no-explicit-any
        const fora = antes.data.filter((p: any) => !novas.some((n: any) => n.pessoa === p.pessoa)).map((p: any) => p.id)
        if (fora.length) falhou((await sb.from('conta_partes').delete().in('id', fora)).error)
        if (novas.length) falhou((await sb.from('conta_partes').upsert(novas, { onConflict: 'conta_mes_id,pessoa' })).error)
      }
      const depois = await sb.from('conta_meses').select('valor,vencimento_original,vencimento_manual,pago_em').eq('id', a.mes_id).single()
      falhou(depois.error)
      return ok({ ajustado: true, mes: nomeMes(m.data.competencia), valor: num(depois.data.valor), vencimento: vencimento(depois.data), pago_em: depois.data.pago_em })
    },
  },

  criar_conta: {
    titulo: 'Criar conta fixa',
    descricao:
      'Cadastra uma conta fixa mensal (luz, aluguel, cartão…). Cada mês vira um item separado: atrasar um mês não trava os seguintes.',
    entrada: z.object(camposConta),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const f = await carregar(sb, eu)
      if (a.mes_inicio && a.mes_fim && a.mes_fim < a.mes_inicio) return erro('O último mês é antes do primeiro.')
      const tipo_id = await tipoPorNome(sb, eu, f, a.tipo)
      const r = await sb.from('contas').insert({
        nome: a.nome, dia_vencimento: a.dia_vencimento, tipo_id: tipo_id ?? null, valor_padrao: a.valor_padrao ?? null,
        notas: a.notas?.trim() || null, ...(a.mes_inicio ? { mes_inicio: comp(a.mes_inicio) } : {}),
        mes_fim: a.mes_fim ? comp(a.mes_fim) : null, ...(a.compartilhada !== undefined ? { compartilhada: a.compartilhada } : {}),
      }).select('id,nome,dia_vencimento').single()
      falhou(r.error)
      await carregar(sb, eu) // cria os meses dela já agora
      return ok({ criada: 'conta', conta_id: r.data.id, nome: r.data.nome, dia_vencimento: r.data.dia_vencimento })
    },
  },

  editar_conta: {
    titulo: 'Editar conta fixa',
    descricao:
      'Muda o cadastro de uma conta (vale daqui para frente: só os meses ainda não pagos se ajustam). Mande só o que muda. ' +
      'ativa = false pausa a conta (para de gerar meses). Compartilhar só o dono pode.',
    entrada: z.object({ conta_id: id, ...Object.fromEntries(Object.entries(camposConta).map(([k, v]) => [k, (v as z.ZodType).optional()])), ativa: z.boolean().optional() }),
    idempotente: true,
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      const f = await carregar(sb, eu)
      const c = f.contas.find((x) => x.id === a.conta_id)
      if (!c) return erro('Conta não encontrada. Use o conta_id de ver_contas.')
      const campos: Record<string, unknown> = {}
      for (const k of ['nome', 'dia_vencimento', 'valor_padrao', 'ativa'] as const) if (a[k] !== undefined) campos[k] = a[k]
      if (a.notas !== undefined) campos.notas = a.notas?.trim() || null
      if (a.mes_inicio !== undefined) campos.mes_inicio = comp(a.mes_inicio)
      if (a.mes_fim !== undefined) campos.mes_fim = a.mes_fim ? comp(a.mes_fim) : null
      if (a.compartilhada !== undefined) {
        if (c.user_id !== eu) return erro('Só quem cadastrou a conta pode mudar o compartilhamento.')
        campos.compartilhada = a.compartilhada
      }
      const tipo_id = await tipoPorNome(sb, eu, f, a.tipo)
      if (tipo_id !== undefined) campos.tipo_id = tipo_id
      if (!Object.keys(campos).length) return erro('Nada para mudar.')
      falhou((await sb.from('contas').update(campos).eq('id', c.id)).error)
      // Igual ao app: ajusta só os meses em aberto (tira os que saíram do período e refaz o vencimento).
      const ini = (campos.mes_inicio as string | undefined) ?? c.mes_inicio
      const fim = campos.mes_fim !== undefined ? campos.mes_fim as string | null : c.mes_fim
      const dia = (campos.dia_vencimento as number | undefined) ?? c.dia_vencimento
      const atual = competenciaDe(diaEm())
      const abertos = f.meses.filter((m) => m.conta_id === c.id && !m.pago_em)
      const fora = abertos.filter((m) => (fim && m.competencia > fim) || m.competencia < ini)
      if (fora.length) falhou((await sb.from('conta_meses').delete().in('id', fora.map((m) => m.id))).error)
      for (const m of abertos) {
        if (fora.includes(m) || m.competencia < atual || m.vencimento_manual) continue
        const v = vencimentoOriginal(m.competencia, dia)
        if (v !== m.vencimento_original) falhou((await sb.from('conta_meses').update({ vencimento_original: v }).eq('id', m.id)).error)
      }
      await carregar(sb, eu)
      return ok({ editada: 'conta', conta_id: c.id, nome: (campos.nome as string) ?? c.nome })
    },
  },

  apagar_conta: {
    titulo: 'Apagar conta fixa',
    descricao: 'Apaga uma conta e TODO o histórico de meses dela (não tem volta). Para só parar de gerar meses, use editar_conta com ativa = false. Confirme com a pessoa antes.',
    entrada: z.object({ conta_id: id }),
    destrutivo: true,
    async rodar(sb: Cliente, a: { conta_id: string }, eu: string): Promise<Resposta> {
      const r = await sb.from('contas').delete().eq('user_id', eu).eq('id', a.conta_id).select('nome')
      falhou(r.error)
      if (!r.data?.length) return erro('Não achei essa conta (ou ela é da parceria: só o dono apaga).')
      return ok({ apagada: 'conta', nome: r.data[0].nome })
    },
  },

  tipo_conta: {
    titulo: 'Criar, renomear ou apagar tipo de conta',
    descricao: 'Gerencia os tipos (categorias) das contas. Apagar um tipo deixa as contas dele sem tipo.',
    entrada: z.object({
      acao: z.enum(['criar', 'renomear', 'apagar']),
      tipo_id: id.optional().describe('Para renomear ou apagar (de ver_contas).'),
      nome: z.string().trim().min(1).max(30).optional().describe('Para criar ou renomear.'),
    }),
    // deno-lint-ignore no-explicit-any
    async rodar(sb: Cliente, a: any, eu: string): Promise<Resposta> {
      if (a.acao !== 'apagar' && !a.nome) return erro('Diga o nome.')
      if (a.acao !== 'criar' && !a.tipo_id) return erro('Diga o tipo_id.')
      const t = await sb.from('conta_tipos').select('id,nome,ordem').eq('user_id', eu)
      falhou(t.error)
      // deno-lint-ignore no-explicit-any
      const igual = (x: any) => x.nome.toLowerCase() === a.nome?.toLowerCase() && x.id !== a.tipo_id
      if (a.acao === 'criar') {
        if (t.data.some(igual)) return ok({ ja_existe: a.nome })
        const r = await sb.from('conta_tipos').insert({ nome: a.nome, ordem: t.data.length }).select('id').single()
        falhou(r.error)
        return ok({ criado: 'tipo', tipo_id: r.data.id, nome: a.nome })
      }
      if (a.acao === 'renomear') {
        if (t.data.some(igual)) return erro(`Já existe o tipo "${a.nome}".`)
        const r = await sb.from('conta_tipos').update({ nome: a.nome }).eq('user_id', eu).eq('id', a.tipo_id).select('id')
        falhou(r.error)
        return r.data.length ? ok({ renomeado: a.nome }) : erro('Tipo não encontrado.')
      }
      const r = await sb.from('conta_tipos').delete().eq('user_id', eu).eq('id', a.tipo_id).select('nome')
      falhou(r.error)
      return r.data.length ? ok({ apagado: 'tipo', nome: r.data[0].nome }) : erro('Tipo não encontrado.')
    },
  },
} as const

/** Contas atrasadas e que vencem no dia (para o ver_dia). Sem a aba Financeiro no banco, devolve null. */
export async function contasDoDia(sb: Cliente, eu: string, dia: string) {
  try {
    const hoje = diaEm()
    const [f, par] = await Promise.all([carregar(sb, eu), parceiro(sb)])
    const venc = f.meses.filter((m) => !m.pago_em && (vencimento(m) === dia || (dia === hoje && vencimento(m) < hoje)))
      .sort((x, y) => vencimento(x).localeCompare(vencimento(y)))
    return venc.map((m) => {
      const l = linha(f, m, hoje, eu, par)
      return { mes_id: l.mes_id, conta: l.conta, vencimento: l.vencimento, valor: l.valor, situacao: l.situacao }
    })
  } catch {
    return null
  }
}
