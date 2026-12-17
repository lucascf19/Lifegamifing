import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { pedirPermissao, permissaoAtual } from '../lib/notify'
import { useStore } from '../lib/store'
import { vibrar } from '../lib/vibrar'
import { Modal } from './ui'

// Aparece uma vez por aparelho, logo depois de entrar na conta (instalação nova e quem já usava).
// Vale para todo mundo que ainda não viu: não precisa de código especial para contas já existentes.
// v2 (16/12/2026): a permissão de horário exato deixou de vir liberada sozinha; todos veem de novo.
const CHAVE = 'permissoes-v2'

type Estado = 'granted' | 'denied' | 'prompt' | 'web' | '…'

export function Permissoes() {
  const { recarregar, avisar } = useStore()
  const [aberto, setAberto] = useState(() => Capacitor.isNativePlatform() && !localStorage.getItem(CHAVE))
  const [notif, setNotif] = useState<Estado>('…')
  const [exato, setExato] = useState<Estado>('…')

  useEffect(() => {
    if (!aberto) return
    permissaoAtual().then(setNotif)
    LocalNotifications.checkExactNotificationSetting().then((r) => setExato(r.exact_alarm as Estado)).catch(() => setExato('granted'))
  }, [aberto])

  if (!aberto) return null
  const fechar = () => { localStorage.setItem(CHAVE, new Date().toISOString()); setAberto(false) }
  const permitirNotif = async () => {
    const ok = await pedirPermissao()
    setNotif(ok ? 'granted' : 'denied')
    if (ok) await recarregar()
  }
  const permitirExato = async () => {
    try {
      const r = await LocalNotifications.changeExactNotificationSetting(); setExato(r.exact_alarm as Estado)
      if (r.exact_alarm === 'granted') await recarregar()
    } catch { /* sem tela */ }
  }
  const testarVibrar = () => { vibrar('forte'); avisar('📳 Vibrou? Se não, confira se o celular não está sem vibração.', 3500) }
  const ok = (s: Estado) => s === 'granted'

  return (
    <Modal aberto aoFechar={fechar} titulo="Permissões do app">
      <div className="form">
      <p className="dialogo-claro">Para o LifeGaming te lembrar das coisas na hora certa, ele precisa de algumas permissões. Leva 10 segundos.</p>
      <div className="perm-lista">
        <div className="perm">
          <span className="perm-icone">🔔</span>
          <div><b>Notificações</b><small>Remédios, refeições, água, eventos e tarefas.</small>
            {notif === 'denied' && <small className="perm-aviso">Bloqueadas. Libere em Configurações › Apps › LifeGaming › Notificações.</small>}</div>
          {ok(notif) ? <span className="perm-ok">✔</span> : <button className="btn btn-principal btn-curto" onClick={permitirNotif}>Permitir</button>}
        </div>
        <div className="perm">
          <span className="perm-icone">⏰</span>
          <div><b>Alarmes no horário exato</b><small>Para o aviso tocar na hora marcada, sem atraso.</small></div>
          {ok(exato) || exato === '…' ? <span className="perm-ok">{exato === '…' ? '…' : '✔'}</span> : <button className="btn btn-principal btn-curto" onClick={permitirExato}>Abrir</button>}
        </div>
        <div className="perm">
          <span className="perm-icone">📳</span>
          <div><b>Vibração</b><small>Já vem liberada pelo Android.</small></div>
          <button className="btn btn-curto" onClick={testarVibrar}>Testar</button>
        </div>
      </div>
      <p className="sub-claro">🔋 Dica: se os avisos atrasarem ou não tocarem com o app fechado, vá em Configurações › Apps › LifeGaming › Bateria e escolha <b>Sem restrições</b>.</p>
      <button className="btn btn-principal" onClick={fechar}>{ok(notif) ? '▶ TUDO CERTO' : 'Agora não'}</button>
      <small className="sub-claro">Dá para ativar depois em Herói › Ajustes.</small>
      </div>
    </Modal>
  )
}
