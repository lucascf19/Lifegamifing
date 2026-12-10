import { useEffect } from 'react'
import { useStore } from '../lib/store'
import { LifeWidget, nativo } from '../lib/ponte'
import { ANON, URL } from '../lib/supabase'
import { cfg, ligada, HIGIENE, REFEICOES, ROTINAS } from '../lib/game'
import { isoDia, somaDias, deIsoDia, DIAS_NOMES } from '../lib/dates'
import { chipsDoDia, contarDia, itensDoDia, lembretesDoDia, tarefasDoDia, COR_EVENTO, COR_LEMBRETE, COR_PARCEIRO, COR_TAREFA } from '../lib/agenda'
import { progressoDia } from '../screens/Rotinas'
import { dosesDoDia } from '../screens/Alquimia'

/** Monta o "retrato" do dia e entrega aos widgets da tela inicial (só no celular). */
export function PonteWidget() {
  const st = useStore()
  const { heroi, agua, registros, remedios, doses, tarefas, compromissos, carregando, compromissosParceiro, missoes, conclusoes, etiquetas, userId, lembretes } = st

  useEffect(() => {
    if (!nativo || carregando || !heroi) return
    const t = window.setTimeout(() => {
      try {
        const hoje = isoDia()
        const amanha = isoDia(somaDias(new Date(), 1))
        const p = progressoDia({ heroi, agua, registros, remedios, doses }, hoje)
        const rotinas = ROTINAS.filter((r) => ligada(heroi.config, r.id)).map((r) => ({
          id: r.id, icone: r.icone, nome: r.nome, valor: Math.round(p[r.id].valor), max: Math.round(p[r.id].max), texto: p[r.id].texto,
        }))
        const nome = (id: string) => remedios.find((r) => r.id === id)?.nome ?? 'Remédio'
        const dosesPend = dosesDoDia(remedios, doses, hoje).filter((x) => !x.tomada && !x.pulada)
          .map((x) => ({ remedio: x.r.id, dia: hoje, horario: x.h, nome: nome(x.r.id) }))
        const dosesAmanha = dosesDoDia(remedios, [], amanha).map((x) => ({ remedio: x.r.id, dia: amanha, horario: x.h, nome: nome(x.r.id) }))
        const feitos = (tipo: string) => new Set(registros.filter((r) => r.dia === hoje && r.tipo === tipo).map((r) => r.item))
        const fr = feitos('refeicao'), fh = feitos('higiene')

        const pend = tarefas.filter((t) => !t.concluida_em)
        const chave = (d: string | null) => d ?? '9999-99-99'
        pend.sort((a, b) => chave(a.data_limite).localeCompare(chave(b.data_limite)) || (a.hora ?? '99').localeCompare(b.hora ?? '99') || a.prioridade - b.prioridade)
        const subDe = (d: string | null, h: string | null) => {
          if (!d) return 'sem data'
          const dt = deIsoDia(d)
          const quando = d === hoje ? 'Hoje' : d === amanha ? 'Amanhã' : d < hoje ? `Atrasada · ${dt.getDate()}/${dt.getMonth() + 1}` : `${DIAS_NOMES[dt.getDay()]} ${dt.getDate()}/${dt.getMonth() + 1}`
          return h ? `${quando} · ${h.slice(0, 5)}` : quando
        }
        const lista = pend.slice(0, 40).map((t) => ({
          id: t.id, titulo: t.titulo, prio: t.prioridade, atrasada: !!t.data_limite && t.data_limite < hoje, sub: subDe(t.data_limite, t.hora),
        }))

        const dias: Record<string, number> = {}
        for (let i = -45; i <= 120; i++) {
          const d = isoDia(somaDias(new Date(), i))
          const n = contarDia(d, compromissos, tarefas) + lembretesDoDia(d, lembretes).length
          if (n > 0) dias[d] = n
        }

        // v8: grade com barrinhas (widget "Calendário em grade") e lista de cada dia (widget "Calendário + dia").
        const todos = [...compromissos, ...compromissosParceiro]
        const corEtq = (id: string | null | undefined) => etiquetas.find((e) => e.id === id)?.cor
        const chips: Record<string, { t: string; c: string }[]> = {}
        const nChips: Record<string, number> = {}
        for (let i = -45; i <= 120; i++) {
          const d = isoDia(somaDias(new Date(), i))
          const cs = chipsDoDia(d, todos, tarefas, userId, corEtq, lembretes).filter((c) => !c.feito)
          if (cs.length) { chips[d] = cs.slice(0, 3).map((c) => ({ t: c.titulo, c: c.cor })); nChips[d] = cs.length }
        }
        const hm = (x: Date) => `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`
        const agenda: Record<string, { h: string; t: string; k: string; c: string; f: boolean }[]> = {}
        for (let i = -7; i <= 60; i++) {
          const d = isoDia(somaDias(new Date(), i))
          const itens = itensDoDia(d, missoes, todos, conclusoes, tarefas, remedios, doses).map((x) => ({
            h: hm(x.inicio), t: x.titulo, f: x.feito,
            k: x.tipo === 'compromisso' ? (x.comp.user_id !== userId ? 'parceiro' : 'evento') : x.tipo === 'missao' ? 'habito' : x.tipo,
            c: x.tipo === 'compromisso' ? (x.comp.user_id !== userId ? COR_PARCEIRO : COR_EVENTO) : x.tipo === 'tarefa' ? (corEtq(x.tarefa.etiqueta_id) ?? COR_TAREFA) : x.tipo === 'missao' ? '#3fae5a' : '#9a9a9a',
          }))
          const semHora = tarefasDoDia(d, tarefas).map((t) => ({ h: '', t: t.titulo, f: !!t.concluida_em, k: 'tarefa', c: corEtq(t.etiqueta_id) ?? COR_TAREFA }))
          const lem = lembretesDoDia(d, lembretes).map((l) => ({ h: l.hora ? l.hora.slice(0, 5) : '', t: l.titulo, f: false, k: 'lembrete', c: COR_LEMBRETE }))
          if (itens.length || semHora.length || lem.length) agenda[d] = [...lem, ...itens, ...semHora]
        }

        const snap = {
          url: URL, anon: ANON, hoje, copo: cfg(heroi.config).copo_ml, rotinas,
          dosesPend, dosesAmanha,
          refeicoesPend: REFEICOES.map((x) => x.id).filter((x) => !fr.has(x)), refeicoesTodas: REFEICOES.map((x) => x.id),
          higienePend: HIGIENE.map((x) => x.id).filter((x) => !fh.has(x)), higieneTodas: HIGIENE.map((x) => x.id),
          tarefas: lista, dias, chips, nChips, agenda,
        }
        LifeWidget.salvar({ json: JSON.stringify(snap) }).catch((e) => console.warn('widget', e))
      } catch (e) { console.warn('widget', e) }
    }, 400)
    return () => window.clearTimeout(t)
  }, [heroi, agua, registros, remedios, doses, tarefas, compromissos, carregando, compromissosParceiro, missoes, conclusoes, etiquetas, userId, lembretes])

  return null
}
