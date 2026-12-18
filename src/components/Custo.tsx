// Mostra ao lado de cada item quanto ele gasta (ou recupera) de HP/MP. Só com o Modo RPG ligado.
import { useStore } from '../lib/store'
import { motorLigado } from '../lib/motorApp'
import { itemEvento, itemMissao, itemTarefa, textoEnergia } from '../lib/aprendizado'
import type { Compromisso, Missao, Tarefa } from '../lib/types'

export function Custo({ tarefa, missao, comp }: { tarefa?: Tarefa; missao?: Missao; comp?: Compromisso }) {
  const { heroi, userId } = useStore()
  const c = heroi?.config
  if (!motorLigado(c)) return null
  if (comp && comp.user_id !== userId) return null
  const i = tarefa ? itemTarefa(tarefa, c) : missao ? itemMissao(missao, c) : comp ? itemEvento(comp) : null
  if (!i) return null
  if (!i.gasto) return <small className="custo zero"> · sem gasto</small>
  return <small className={`custo ${i.recupera ? 'pos' : 'neg'}`}> · {textoEnergia(i.alvo, i.gasto, i.recupera)}</small>
}
