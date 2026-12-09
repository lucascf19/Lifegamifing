import { Capacitor, registerPlugin } from '@capacitor/core'

/** Plugin nativo (PontePlugin.java): sessão compartilhada com os widgets + snapshot + ações vindas do widget. */
interface LifeWidgetPlugin {
  getItem(o: { key: string }): Promise<{ value: string | null }>
  setItem(o: { key: string; value: string }): Promise<void>
  removeItem(o: { key: string }): Promise<void>
  salvar(o: { json: string }): Promise<void>
  pegarAcao(): Promise<{ acao: string | null }>
  addListener(ev: 'acao', fn: () => void): Promise<{ remove: () => void }>
}

export const nativo = Capacitor.isNativePlatform()
export const LifeWidget = registerPlugin<LifeWidgetPlugin>('LifeWidget')

/** Guarda a sessão do Supabase no armazenamento nativo para o widget também poder usar. */
export const armazenamentoNativo = {
  async getItem(key: string): Promise<string | null> {
    try {
      const { value } = await LifeWidget.getItem({ key })
      if (value != null) return value
      const antigo = localStorage.getItem(key) // migra a sessão que já existia
      if (antigo != null) {
        await LifeWidget.setItem({ key, value: antigo })
        localStorage.removeItem(key)
      }
      return antigo
    } catch {
      return localStorage.getItem(key)
    }
  },
  async setItem(key: string, value: string) {
    try { await LifeWidget.setItem({ key, value }) } catch { localStorage.setItem(key, value) }
  },
  async removeItem(key: string) {
    try { await LifeWidget.removeItem({ key }) } catch { /* nada */ }
    localStorage.removeItem(key)
  },
}

// ===== Ações vindas do widget (abrir aba, dia, timer, rotina, nova tarefa) =====

let pendente: string | null = null
const EV = 'lifegaming-acao'

/** Pede ao app para abrir algo (mesmo caminho das ações do widget). */
export function pedirAcao(a: string) { publicar(a) }

function publicar(a: string) {
  pendente = a
  window.dispatchEvent(new CustomEvent(EV, { detail: a }))
}

/** Liga a escuta (chamar uma vez quando o app estiver logado). */
export function ouvirAcoesWidget(): () => void {
  if (!nativo) return () => {}
  const buscar = () => LifeWidget.pegarAcao().then(({ acao }) => { if (acao) publicar(acao) }).catch(() => {})
  buscar()
  let rm: { remove: () => void } | null = null
  LifeWidget.addListener('acao', buscar).then((h) => { rm = h })
  return () => rm?.remove()
}

/** Consome a ação pendente se começar com o prefixo (ex.: "dia:"), devolvendo o resto. */
export function consumirAcao(prefixo: string): string | null {
  if (pendente && pendente.startsWith(prefixo)) {
    const r = pendente.slice(prefixo.length)
    pendente = null
    return r
  }
  return null
}

/** Chama fn quando chegar uma ação com esse prefixo (inclusive se já estava pendente). */
export function aoReceberAcao(prefixo: string, fn: (resto: string) => void): () => void {
  const r = consumirAcao(prefixo)
  if (r != null) fn(r)
  const h = () => { const x = consumirAcao(prefixo); if (x != null) fn(x) }
  window.addEventListener(EV, h)
  return () => window.removeEventListener(EV, h)
}

/** Escuta todas as ações sem consumir (o App usa para trocar de aba). */
export function ouvirTodas(fn: (a: string) => void): () => void {
  const h = (e: Event) => fn((e as CustomEvent<string>).detail)
  window.addEventListener(EV, h)
  return () => window.removeEventListener(EV, h)
}
