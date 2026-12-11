// Rodar: deno test supabase/functions/mcp/datas_test.ts
import { assertEquals } from 'jsr:@std/assert@^1'
import { diaDaSemana, diaEm, horaEm, instante, lembreteOcorreEm, ocorreEm, somarDias } from './datas.ts'

Deno.test('dia e hora no fuso de Brasília', () => {
  // 02:30 UTC de 12/12 ainda é 23:30 de 11/12 em Brasília
  const d = new Date('2026-12-12T02:30:00Z')
  assertEquals(diaEm(d), '2026-12-11')
  assertEquals(horaEm(d), '23:30')
  assertEquals(instante('2026-12-11', '09:00'), '2026-12-11T12:00:00.000Z')
  assertEquals(diaEm(new Date(instante('2026-12-31', '23:59'))), '2026-12-31')
})

Deno.test('dia da semana e soma de dias', () => {
  assertEquals(diaDaSemana('2026-12-11'), 5) // sexta
  assertEquals(diaDaSemana('2026-12-13'), 0) // domingo
  assertEquals(somarDias('2026-12-31', 1), '2027-01-01')
})

Deno.test('repetição de eventos igual a public.ocorre_em', () => {
  assertEquals(ocorreEm(null, [], '2026-12-11', '2026-12-11'), true)
  assertEquals(ocorreEm(null, [], '2026-12-11', '2026-12-12'), false)
  assertEquals(ocorreEm('semanal', [], '2026-12-04', '2026-12-11'), true)
  assertEquals(ocorreEm('semanal', [], '2026-12-04', '2026-12-10'), false)
  assertEquals(ocorreEm('semanal', [], '2026-12-11', '2026-12-04'), false) // antes do início
  assertEquals(ocorreEm('quinzenal', [], '2026-12-04', '2026-12-18'), true)
  assertEquals(ocorreEm('quinzenal', [], '2026-12-04', '2026-12-11'), false)
  assertEquals(ocorreEm('mensal', [], '2026-01-31', '2026-02-28'), true)
  assertEquals(ocorreEm('mensal', [], '2026-01-31', '2026-03-31'), true)
  assertEquals(ocorreEm('mensal', [], '2026-01-31', '2026-03-30'), false)
  assertEquals(ocorreEm('dias', [1, 4], '2026-12-01', '2026-12-14'), true) // segunda
  assertEquals(ocorreEm('dias', [1, 4], '2026-12-01', '2026-12-11'), false) // sexta
})

Deno.test('lembretes iguais a lembreteEm do app (src/lib/agenda.test.ts)', () => {
  assertEquals(lembreteOcorreEm('anual', '1990-03-14', '2026-03-14'), true)
  assertEquals(lembreteOcorreEm('anual', '1990-03-14', '2026-03-15'), false)
  assertEquals(lembreteOcorreEm('anual', '1990-03-14', '1989-03-14'), false)
  assertEquals(lembreteOcorreEm('anual', '2000-02-29', '2027-02-28'), true)
  assertEquals(lembreteOcorreEm('anual', '2000-02-29', '2028-02-29'), true)
  assertEquals(lembreteOcorreEm('anual', '2000-02-29', '2028-02-28'), false)
  assertEquals(lembreteOcorreEm('mensal', '2026-01-31', '2026-02-28'), true)
  assertEquals(lembreteOcorreEm('mensal', '2026-01-31', '2026-04-30'), true)
  assertEquals(lembreteOcorreEm('mensal', '2026-01-31', '2026-05-31'), true)
  assertEquals(lembreteOcorreEm('semanal', '2026-12-10', '2026-12-17'), true)
  assertEquals(lembreteOcorreEm(null, '2026-12-10', '2026-12-10'), true)
  assertEquals(lembreteOcorreEm(null, '2026-12-10', '2027-12-10'), false)
})
