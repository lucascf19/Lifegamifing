import { useEffect } from 'react'
import { useStore } from '../lib/store'
import { LifeWidget, nativo } from '../lib/ponte'
import { ANON, URL } from '../lib/supabase'
import { cfg, ligada, HIGIENE, REFEICOES, ROTINAS } from '../lib/game'
import { isoDia, somaDias, deIsoDia, DIAS_NOMES } from '../lib/dates'
import { contarDia } from '../lib/agenda'
import { progressoDia } from '../screens/Rotinas'
import { dosesDoDia } from '../screens/Alquimia'

/** Monta o "retrato" do dia e entrega aos widgets da tela inicial (só no celular). */
export function PonteWidget() {
  const st = useStore()
  const { heroi, agua, registros, remedios, doses, tarefas, compromissos, carregando } = st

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
          const n = contarDia(d, compromissos, tarefas)
          if (n > 0) dias[d] = n
        }

        const snap = {
          url: URL, anon: ANON, hoje, copo: cfg(heroi.config).copo_ml, rotinas,
          dosesPend, dosesAmanha,
          refeicoesPend: REFEICOES.map((x) => x.id).filter((x) => !fr.has(x)), refeicoesTodas: REFEICOES.map((x) => x.id),
          higienePend: HIGIENE.map((x) => x.id).filter((x) => !fh.has(x)), higieneTodas: HIGIENE.map((x) => x.id),
          tarefas: lista, dias,
        }
        LifeWidget.salvar({ json: JSON.stringify(snap) }).catch((e) => console.warn('widget', e))
      } catch (e) { console.warn('widget', e) }
    }, 400)
    return () => window.clearTimeout(t)
  }, [heroi, agua, registros, remedios, doses, tarefas, compromissos, carregando])

  return null
}
