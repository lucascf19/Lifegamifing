import { useMemo } from 'react'
import { useStore } from './store'
import { motorHoje, motorLigado, previsaoHoje, textoExcesso } from './motorApp'
import { isoDia } from './dates'
import type { Alvo } from './motor'

/**
 * v6 etapa 3: alerta de excesso no formulário. Com o item que está sendo editado (`extra`),
 * diz se o que falta hoje passa da energia atual. null = Modo RPG desligado, item não é de hoje ou dá conta.
 */
export function useAlertaExcesso(extra: { dia: string | null; alvo: Alvo; gasto: number; recupera: boolean; ignorar?: string }): string | null {
  const store = useStore()
  const { heroi } = store
  const mt = useMemo(
    () => (heroi && motorLigado(heroi.config) ? motorHoje({ ...store, config: heroi.config, metaAguaMl: heroi.meta_agua_ml }, new Date(), 0) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heroi, store.missoes, store.conclusoes, store.tarefas, store.compromissos, store.doses, store.agua, store.registros, store.escudos],
  )
  if (!mt || extra.dia !== isoDia() || extra.recupera || !extra.gasto) return null
  const p = previsaoHoje({ ...store, config: heroi?.config }, mt.pendentesHoje, new Date(), extra)
  return textoExcesso(p, mt.estado)
}
