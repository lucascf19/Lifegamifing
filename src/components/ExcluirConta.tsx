import { useState } from 'react'
import { excluirMinhaConta } from '../lib/consentimento'
import { sairDaConta } from '../lib/push'
import { Modal } from './ui'

/** Excluir a conta: pede para digitar EXCLUIR, apaga tudo no servidor e sai. Não tem volta. */
export function ExcluirConta({ aoFechar }: { aoFechar: () => void }) {
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const pode = texto.trim().toUpperCase() === 'EXCLUIR'

  async function excluir() {
    setOcupado(true); setErro(null)
    try {
      await excluirMinhaConta('EXCLUIR')
      localStorage.clear()
      await sairDaConta().catch(() => undefined)
    } catch (e) {
      setOcupado(false)
      setErro(e instanceof Error && /fetch|network/i.test(e.message) ? 'Sem conexão. Tente de novo com internet.' : 'Não consegui excluir agora. Tente de novo em instantes.')
    }
  }

  return (
    <Modal aberto aoFechar={ocupado ? () => undefined : aoFechar} titulo="Excluir minha conta">
      <div className="form">
        <p className="dialogo-claro">Isso apaga <b>para sempre</b> sua conta e tudo o que está nela: tarefas, hábitos, agenda, notas, contas, humor, sono, remédios, medidas e o herói.</p>
        <p className="sub-claro">Se você divide coisas com alguém, essa pessoa deixa de ver o que era seu (listas, notas e eventos compartilhados) e a parceria acaba. Não dá para desfazer.</p>
        <label>
          Para confirmar, digite EXCLUIR
          <input value={texto} onChange={(e) => setTexto(e.target.value)} autoCapitalize="characters" autoComplete="off" />
        </label>
        {erro && <p className="msg">{erro}</p>}
        <button className="btn btn-perigo" disabled={!pode || ocupado} onClick={excluir}>{ocupado ? 'Excluindo…' : 'Excluir tudo para sempre'}</button>
        <button className="btn" disabled={ocupado} onClick={aoFechar}>Cancelar</button>
      </div>
    </Modal>
  )
}
