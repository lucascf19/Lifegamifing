/**
 * Troca de cor dos personagens em imagem (skin). Cada pose tem um "mapa de partes" (PNG sem perda):
 * vermelho = qual parte (50 camiseta, 100 calça, 150 pele, 200 cabelo/barba), verde = luz e sombra
 * daquela parte (255 = tom cheio). A cor escolhida é multiplicada pela luz, então o traço e a sombra ficam.
 */
export type Parte = 'camiseta' | 'calca' | 'pele' | 'cabelo'
export type Cores = Partial<Record<Parte, string>>

export const PARTES: { id: Parte; nome: string; k: number }[] = [
  { id: 'camiseta', nome: 'Camiseta', k: 1 },
  { id: 'calca', nome: 'Calça', k: 2 },
  { id: 'pele', nome: 'Pele', k: 3 },
  { id: 'cabelo', nome: 'Cabelo e barba', k: 4 },
]

export function temCor(cores?: Cores): cores is Cores {
  return !!cores && PARTES.some((p) => /^#[0-9a-f]{6}$/i.test(cores[p.id] ?? ''))
}

function rgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null
}

const imagens = new Map<string, Promise<ImageData>>()
function dados(url: string): Promise<ImageData> {
  let p = imagens.get(url)
  if (!p) {
    p = new Promise((ok, erro) => {
      const img = new Image()
      img.onload = () => {
        const c = document.createElement('canvas')
        c.width = img.naturalWidth; c.height = img.naturalHeight
        const ctx = c.getContext('2d', { willReadFrequently: true })
        if (!ctx) return erro(new Error('sem canvas'))
        ctx.drawImage(img, 0, 0)
        ok(ctx.getImageData(0, 0, c.width, c.height))
      }
      img.onerror = () => erro(new Error('imagem não carregou'))
      img.src = url
    })
    imagens.set(url, p)
  }
  return p
}

const prontas = new Map<string, Promise<string>>()
/** Devolve a pose pintada (data URL). Guarda as últimas 60 combinações. */
export function pintar(base: string, mapa: string, cores: Cores): Promise<string> {
  const chave = `${base}|${PARTES.map((p) => cores[p.id] ?? '').join(',')}`
  let p = prontas.get(chave)
  if (p) return p
  p = Promise.all([dados(base), dados(mapa)]).then(([b, m]) => {
    const cor: ([number, number, number] | null)[] = [null, ...PARTES.map((x) => rgb(cores[x.id] ?? ''))]
    const out = new ImageData(new Uint8ClampedArray(b.data), b.width, b.height)
    const d = out.data, md = m.data
    for (let i = 0; i < d.length; i += 4) {
      const c = cor[Math.round(md[i] / 50)]
      if (!c) continue
      const luz = md[i + 1] / 255
      d[i] = c[0] * luz; d[i + 1] = c[1] * luz; d[i + 2] = c[2] * luz
    }
    const cv = document.createElement('canvas')
    cv.width = out.width; cv.height = out.height
    cv.getContext('2d')!.putImageData(out, 0, 0)
    return cv.toDataURL('image/png')
  })
  p.catch(() => prontas.delete(chave))
  prontas.set(chave, p)
  if (prontas.size > 60) prontas.delete(prontas.keys().next().value!)
  return p
}
