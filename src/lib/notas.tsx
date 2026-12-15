// v18: Notas (estilo Keep). Fica fora do store principal: carrega sozinho, escuta o Realtime
// (lista de compras compartilhada atualiza na hora nos dois celulares) e guarda qual nota/tarefa
// está aberta por cima de qualquer aba (os botões nota ↔ tarefa usam isso).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { useStore } from './store'
import type { Nota, NotaItem } from './types'
import { proximaOrdem } from './notasLogica'

type CamposNota = Partial<Pick<Nota, 'tipo' | 'titulo' | 'texto' | 'cor' | 'fixada' | 'arquivada' | 'compartilhada'>>

interface NotasCtx {
  /** A migração v18 já está no banco? */
  ativo: boolean
  carregado: boolean
  notas: Nota[]
  nota: (id: string | null | undefined) => Nota | undefined
  recarregarNotas: () => Promise<void>
  /** Cria e devolve o id (null se falhou). */
  criarNota: (campos: CamposNota, itens?: { texto: string; feito?: boolean }[]) => Promise<string | null>
  salvarNota: (id: string, campos: CamposNota) => Promise<void>
  apagarNota: (id: string, aviso?: string | null) => Promise<void>
  adicionarItem: (notaId: string, texto: string) => Promise<void>
  editarItem: (id: string, texto: string) => Promise<void>
  alternarItem: (id: string) => Promise<void>
  apagarItem: (id: string) => Promise<void>
  limparMarcados: (notaId: string) => Promise<void>
  /** Troca todos os itens de uma vez (ao virar texto em lista). */
  trocarItens: (notaId: string, itens: { texto: string; feito: boolean }[]) => Promise<void>
  /** Liga (ou solta, com null) a nota numa tarefa minha. */
  ligarTarefa: (tarefaId: string, notaId: string | null) => Promise<void>
  /** O que está aberto por cima das abas. */
  notaAberta: string | null
  abrirNota: (id: string | null) => void
  tarefaAberta: string | null
  abrirTarefa: (id: string | null) => void
}

const Ctx = createContext<NotasCtx | null>(null)

export function useNotas() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useNotas fora do NotasProvider')
  return s
}

function falhou(e: { message: string } | null) {
  if (e) throw new Error(e.message)
}

export function NotasProvider({ children }: { children: ReactNode }) {
  const { userId, avisar, recarregar } = useStore()
  const [ativo, setAtivo] = useState(false)
  const [carregado, setCarregado] = useState(false)
  const [notas, setNotas] = useState<Nota[]>([])
  const [notaAberta, setNotaAberta] = useState<string | null>(null)
  const [tarefaAberta, setTarefaAberta] = useState<string | null>(null)

  const recarregarNotas = useCallback(async () => {
    const [n, i] = await Promise.all([
      supabase.from('notas').select('*'),
      supabase.from('nota_itens').select('id,nota_id,texto,feito,ordem').order('ordem'),
    ])
    if (n.error || i.error) { setAtivo(false); setCarregado(true); return } // sem a v18: a aba avisa
    const itens = (i.data ?? []) as NotaItem[]
    setNotas(((n.data ?? []) as Omit<Nota, 'itens'>[]).map((x) => ({ ...x, itens: itens.filter((it) => it.nota_id === x.id) })))
    setAtivo(true)
    setCarregado(true)
  }, [])

  // Carrega, recarrega ao voltar para o app e escuta o Realtime (as regras de acesso valem lá também).
  const espera = useRef<number | undefined>(undefined)
  useEffect(() => {
    recarregarNotas()
    const logo = () => { window.clearTimeout(espera.current); espera.current = window.setTimeout(recarregarNotas, 350) }
    const onVis = () => document.visibilityState === 'visible' && logo()
    document.addEventListener('visibilitychange', onVis)
    const canal = supabase.channel(`notas-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notas' }, logo)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nota_itens' }, logo)
      .subscribe()
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.clearTimeout(espera.current)
      supabase.removeChannel(canal)
    }
  }, [recarregarNotas, userId])

  /** Muda na tela na hora, grava, e se der erro avisa e volta ao que está no banco. */
  const otimista = useCallback(async (mudar: (n: Nota[]) => Nota[], gravar: () => Promise<void>) => {
    setNotas(mudar)
    try { await gravar() } catch (e) { avisar('⚠ ' + (e as Error).message); await recarregarNotas() }
  }, [avisar, recarregarNotas])

  const mexerItens = (notaId: string, f: (it: NotaItem[]) => NotaItem[]) => (ns: Nota[]) =>
    ns.map((n) => (n.id === notaId ? { ...n, itens: f(n.itens), updated_at: new Date().toISOString() } : n))
  const notaDoItem = (id: string) => notas.find((n) => n.itens.some((i) => i.id === id))

  const valor = useMemo<NotasCtx>(() => ({
    ativo, carregado, notas, notaAberta, tarefaAberta,
    nota: (id) => (id ? notas.find((n) => n.id === id) : undefined),
    recarregarNotas,
    abrirNota: (id) => { setTarefaAberta(null); setNotaAberta(id) },
    abrirTarefa: (id) => { setNotaAberta(null); setTarefaAberta(id) },

    criarNota: async (campos, itens = []) => {
      try {
        const r = await supabase.from('notas').insert(campos).select('*').single()
        falhou(r.error)
        const nota = r.data as Omit<Nota, 'itens'>
        let criados: NotaItem[] = []
        if (itens.length) {
          const ri = await supabase.from('nota_itens')
            .insert(itens.map((x, k) => ({ nota_id: nota.id, texto: x.texto, feito: !!x.feito, ordem: k })))
            .select('id,nota_id,texto,feito,ordem')
          falhou(ri.error)
          criados = ri.data as NotaItem[]
        }
        setNotas((ns) => [{ ...nota, itens: criados }, ...ns.filter((n) => n.id !== nota.id)])
        return nota.id
      } catch (e) { avisar('⚠ ' + (e as Error).message); return null }
    },

    salvarNota: (id, campos) => otimista(
      (ns) => ns.map((n) => (n.id === id ? { ...n, ...campos, updated_at: new Date().toISOString() } : n)),
      async () => falhou((await supabase.from('notas').update(campos).eq('id', id)).error),
    ),

    apagarNota: async (id, aviso = 'Nota apagada.') => {
      await otimista((ns) => ns.filter((n) => n.id !== id), async () => {
        falhou((await supabase.from('notas').delete().eq('id', id)).error)
        if (aviso) avisar(aviso)
      })
      setNotaAberta((x) => (x === id ? null : x))
      recarregar() // as tarefas ligadas a ela ficaram sem nota
    },

    adicionarItem: async (notaId, texto) => {
      const t = texto.trim().slice(0, 500)
      const n = notas.find((x) => x.id === notaId)
      if (!t || !n) return
      const ordem = proximaOrdem(n.itens)
      const temp: NotaItem = { id: 'novo-' + Math.random().toString(36).slice(2), nota_id: notaId, texto: t, feito: false, ordem }
      await otimista(mexerItens(notaId, (it) => [...it, temp]), async () => {
        const r = await supabase.from('nota_itens').insert({ nota_id: notaId, texto: t, ordem }).select('id,nota_id,texto,feito,ordem').single()
        falhou(r.error)
        setNotas(mexerItens(notaId, (it) => it.map((x) => (x.id === temp.id ? (r.data as NotaItem) : x))))
      })
    },

    editarItem: async (id, texto) => {
      const t = texto.trim().slice(0, 500)
      const n = notaDoItem(id)
      if (!n || id.startsWith('novo-')) return
      if (!t) {
        await otimista(mexerItens(n.id, (it) => it.filter((x) => x.id !== id)),
          async () => falhou((await supabase.from('nota_itens').delete().eq('id', id)).error))
        return
      }
      if (n.itens.find((i) => i.id === id)?.texto === t) return
      await otimista(mexerItens(n.id, (it) => it.map((x) => (x.id === id ? { ...x, texto: t } : x))),
        async () => falhou((await supabase.from('nota_itens').update({ texto: t }).eq('id', id)).error))
    },

    alternarItem: async (id) => {
      const n = notaDoItem(id)
      const item = n?.itens.find((i) => i.id === id)
      if (!n || !item || id.startsWith('novo-')) return
      await otimista(mexerItens(n.id, (it) => it.map((x) => (x.id === id ? { ...x, feito: !x.feito } : x))),
        async () => falhou((await supabase.from('nota_itens').update({ feito: !item.feito }).eq('id', id)).error))
    },

    apagarItem: async (id) => {
      const n = notaDoItem(id)
      if (!n || id.startsWith('novo-')) return
      await otimista(mexerItens(n.id, (it) => it.filter((x) => x.id !== id)),
        async () => falhou((await supabase.from('nota_itens').delete().eq('id', id)).error))
    },

    limparMarcados: async (notaId) => {
      await otimista(mexerItens(notaId, (it) => it.filter((x) => !x.feito)),
        async () => falhou((await supabase.from('nota_itens').delete().eq('nota_id', notaId).eq('feito', true)).error))
    },

    trocarItens: async (notaId, itens) => {
      await otimista(mexerItens(notaId, () => []), async () => {
        falhou((await supabase.from('nota_itens').delete().eq('nota_id', notaId)).error)
        if (itens.length) {
          const r = await supabase.from('nota_itens')
            .insert(itens.map((x, k) => ({ nota_id: notaId, texto: x.texto, feito: x.feito, ordem: k })))
            .select('id,nota_id,texto,feito,ordem')
          falhou(r.error)
          setNotas(mexerItens(notaId, () => r.data as NotaItem[]))
        }
      })
    },

    ligarTarefa: async (tarefaId, notaId) => {
      try {
        falhou((await supabase.from('tarefas').update({ nota_id: notaId }).eq('id', tarefaId)).error)
        avisar(notaId ? '📝 Nota ligada à tarefa.' : 'Nota solta da tarefa.')
      } catch (e) { avisar('⚠ ' + (e as Error).message) }
      await recarregar()
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [ativo, carregado, notas, notaAberta, tarefaAberta, recarregarNotas, otimista, avisar, recarregar])

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}
