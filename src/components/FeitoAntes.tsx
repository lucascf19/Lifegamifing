import { useState } from 'react'
import { useStore, type FeitoAtrasado } from '../lib/store'
import { Modal } from './ui'

const pad = (n: number) => String(n).padStart(2, '0')
const paraCampo = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`

/**
 * Marcar algo vale como "fiz agora" (padrão). Só quando o item já estava atrasado aparece,
 * por alguns segundos, a opção "fiz antes e esqueci de anotar".
 */
export function FeitoAntes() {
  const { feitoAtrasado, fecharFeitoAtrasado, registrarFeitoAntes } = useStore()
  const [aberto, setAberto] = useState<FeitoAtrasado | null>(null)
  const [quando, setQuando] = useState('')

  return (
    <>
      {feitoAtrasado && !aberto && (
        <div className="feito-antes" role="status">
          <span>✔ Marcado como feito agora.</span>
          <button className="btn" onClick={() => { setAberto(feitoAtrasado); setQuando(paraCampo(feitoAtrasado.sugestao)); fecharFeitoAtrasado() }}>
            🕘 Fiz antes, esqueci de anotar
          </button>
          <button className="btn-x" onClick={fecharFeitoAtrasado} aria-label="Fechar">✕</button>
        </div>
      )}
      <Modal aberto={!!aberto} aoFechar={() => setAberto(null)} titulo="QUANDO VOCÊ FEZ?">
        {aberto && (
          <div className="form">
            <p className="sub-claro"><b>{aberto.titulo}</b><br />{aberto.tipo === 'compromisso' ? 'Diga quando foi de verdade, para ficar certo no histórico.' : 'Diga quando fez de verdade. Se foi dentro do prazo, o atraso sai da conta.'}</p>
            <label>Feito em
              <input type="datetime-local" value={quando} max={paraCampo(new Date())} onChange={(e) => setQuando(e.target.value)} />
            </label>
            <button className="btn btn-principal" disabled={!quando}
              onClick={async () => { const f = aberto; setAberto(null); await registrarFeitoAntes(f, new Date(quando)) }}>✔ SALVAR</button>
            <button className="btn" onClick={() => setAberto(null)}>Não, fiz agora mesmo</button>
          </div>
        )}
      </Modal>
    </>
  )
}
