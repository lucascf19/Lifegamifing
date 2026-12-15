// Testes sem banco: regras copiadas do app e o caminho de algumas ferramentas com um Supabase de mentira.
import { assertEquals } from 'jsr:@std/assert@1'
import { McpServer } from 'npm:@modelcontextprotocol/server@^2.5.0'
import { corpo } from './corpo.ts'
import { contas } from './contas.ts'
import { ferramentas } from './ferramentas.ts'
import { escudosAgora, mais, nivelDe } from './mais.ts'
import { acharItem, nomeDaNota, notas } from './notas.ts'

const todas = { ...ferramentas, ...corpo, ...contas, ...mais, ...notas }

Deno.test('todas as ferramentas registram no servidor MCP, sem nome repetido', () => {
  const nomes = [ferramentas, corpo, contas, mais, notas].flatMap((g) => Object.keys(g))
  assertEquals(new Set(nomes).size, nomes.length)
  const s = new McpServer({ name: 't', version: '0' })
  for (const [nome, f] of Object.entries(todas)) {
    s.registerTool(nome, { title: f.titulo, description: f.descricao, inputSchema: f.entrada }, () => ({ content: [] }))
  }
})

Deno.test('nível: igual ao app (100, depois +50 por nível)', () => {
  assertEquals(nivelDe(0).nivel, 1)
  assertEquals(nivelDe(99).nivel, 1)
  assertEquals(nivelDe(100), { nivel: 2, xp_no_nivel: 0, xp_para_o_proximo: 150 })
  assertEquals(nivelDe(250).nivel, 3)
})

Deno.test('escudo: começa com 1, +1 na segunda até 2, dia usado gasta', () => {
  // 15/12/2026 é terça. Sem escudo usado: já passou por várias segundas → 2.
  assertEquals(escudosAgora(new Set(), '2026-12-15'), { saldo: 2, ativo: false })
  // Usou ontem (segunda) e hoje: segunda deu +1 (já estava em 2), gastou 1 → 1; hoje gasta mais 1 → 0.
  assertEquals(escudosAgora(new Set(['2026-12-14', '2026-12-15']), '2026-12-15'), { saldo: 0, ativo: true })
  assertEquals(escudosAgora(new Set(['2026-12-14']), '2026-12-15'), { saldo: 1, ativo: false })
})

/** Supabase de mentira: grava as chamadas e devolve o que a tabela/RPC mandar. */
function falso(respostas: Record<string, unknown>) {
  const chamadas: { alvo: string; op: string; args: unknown[] }[] = []
  const consulta = (alvo: string) => {
    const q: Record<string, unknown> = {}
    const fim = () => Promise.resolve({ data: respostas[alvo] ?? null, error: null })
    for (const m of ['select', 'eq', 'in', 'gte', 'or', 'order', 'limit', 'ilike', 'is', 'insert', 'update', 'upsert', 'delete']) {
      q[m] = (...args: unknown[]) => { chamadas.push({ alvo, op: m, args }); return q }
    }
    q.single = fim
    q.maybeSingle = fim
    q.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => fim().then(ok, no)
    return q
  }
  return {
    chamadas,
    from: consulta,
    rpc: (nome: string, args: unknown) => { chamadas.push({ alvo: 'rpc:' + nome, op: 'rpc', args: [args] }); return Promise.resolve({ data: respostas['rpc:' + nome] ?? null, error: null }) },
  }
}

Deno.test('registrar_sono: dormiu 23:30 e acordou 07:00 vira a noite anterior', async () => {
  const sb = falso({ 'rpc:registrar_sono': 450 })
  const r = await corpo.registrar_sono.rodar(sb, { dormiu_hora: '23:30', acordou_hora: '07:00', acordou_dia: '2026-12-10' })
  const args = sb.chamadas.find((c) => c.alvo === 'rpc:registrar_sono')!.args[0]
  assertEquals(args, { p_inicio: '2026-12-10T02:30:00.000Z', p_fim: '2026-12-10T10:00:00.000Z', p_dia: '2026-12-10' })
  assertEquals(JSON.parse(r.content[0].text).horas, '7h30')
})

Deno.test('marcar_rotina: já feito não chama o banco de novo', async () => {
  const sb = falso({ registros: [{ id: 'x' }] })
  const r = await corpo.marcar_rotina.rodar(sb, { item: 'almoco', feito: true, dia: '2026-12-10' }, 'eu')
  assertEquals(JSON.parse(r.content[0].text).ja_estava, true)
  assertEquals(sb.chamadas.some((c) => c.op === 'rpc'), false)
})

Deno.test('marcar_dose: recusa horário que o remédio não tem', async () => {
  const sb = falso({ remedios: { nome: 'Vitamina D', horarios: ['08:00:00'] } })
  const r = await corpo.marcar_dose.rodar(sb, { remedio_id: 'r', horario: '09:00', acao: 'tomei', dia: '2026-12-10' }, 'eu')
  assertEquals(r.isError, true)
})

Deno.test('marcar_dose: dose pulada vira tomada pela função do banco', async () => {
  const sb = falso({ remedios: { nome: 'Vitamina D', horarios: ['08:00:00'] }, doses: { id: 'd', pulada: true } })
  const r = await corpo.marcar_dose.rodar(sb, { remedio_id: 'r', horario: '08:00', acao: 'tomei', dia: '2026-12-10' }, 'eu')
  assertEquals(JSON.parse(r.content[0].text).situacao, 'tomada')
  assertEquals(sb.chamadas.find((c) => c.op === 'rpc')!.alvo, 'rpc:alternar_dose')
})

Deno.test('escudo: só insere quando tem saldo', async () => {
  const dia = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() - n * 86_400_000))
  const usados = [dia(1), dia(2), dia(3), dia(8), dia(9), dia(10)]
  const sb = falso({ escudos: usados.map((d) => ({ dia: d })) })
  const r = await mais.escudo.rodar(sb, { acao: 'ligar' }, 'eu')
  const saldo = escudosAgora(new Set(usados), dia(0)).saldo
  assertEquals(sb.chamadas.some((c) => c.alvo === 'escudos' && c.op === 'insert'), saldo > 0)
  assertEquals(!!r.isError, saldo < 1)
})

Deno.test('notas: nome da nota e item achado pelo texto sem acento', () => {
  assertEquals(nomeDaNota({ titulo: '', texto: 'Medidas\n80 cm' }), 'Medidas')
  assertEquals(nomeDaNota({ titulo: '', texto: '', itens: [{ texto: 'leite' }] }), 'leite')
  const itens = [{ id: '1', texto: 'Café' }, { id: '2', texto: 'Pão de forma' }]
  assertEquals(acharItem(itens, 'cafe')?.id, '1')
  assertEquals(acharItem(itens, 'pao')?.id, '2')
  assertEquals(acharItem(itens, '2')?.id, '2')
  assertEquals(acharItem(itens, 'ovo'), undefined)
})

Deno.test('itens_da_nota: adicionar entra no fim da lista achada pelo nome', async () => {
  const sb = falso({
    notas: [{ id: 'n1', tipo: 'lista', titulo: 'Mercado', texto: '', user_id: 'eu' }],
    nota_itens: [{ id: 'i1', texto: 'Leite', feito: false, ordem: 4 }],
  })
  const r = await notas.itens_da_nota.rodar(sb, { acao: 'adicionar', nome: 'mercado', itens: ['Café'] })
  const ins = sb.chamadas.find((c) => c.alvo === 'nota_itens' && c.op === 'insert')!.args[0]
  assertEquals(ins, [{ nota_id: 'n1', texto: 'Café', ordem: 5 }])
  assertEquals(!!r.isError, false)
})

Deno.test('itens_da_nota: nota de texto não tem itens', async () => {
  const sb = falso({ notas: { id: 'n2', tipo: 'texto', titulo: 'Ideias', texto: 'x', user_id: 'eu' } })
  const r = await notas.itens_da_nota.rodar(sb, { acao: 'adicionar', nota_id: '00000000-0000-0000-0000-000000000002', itens: ['a'] })
  assertEquals(r.isError, true)
})

Deno.test('nota: parceria não apaga nota que não é dela', async () => {
  const sb = falso({ notas: { id: 'n3', tipo: 'lista', titulo: 'Mercado', texto: '', user_id: 'outra' } })
  const r = await notas.nota.rodar(sb, { acao: 'apagar', nota_id: '00000000-0000-0000-0000-000000000003' }, 'eu')
  assertEquals(r.isError, true)
  assertEquals(sb.chamadas.some((c) => c.op === 'delete'), false)
})
