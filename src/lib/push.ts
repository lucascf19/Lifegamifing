import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { LocalNotifications } from '@capacitor/local-notifications'
import { supabase } from './supabase'
import { PUSH_FIREBASE } from './projeto'

// Push remoto da agenda do casal (migration v14 + função push-agenda).
// Quando o parceiro cria, muda, apaga ou passa um evento, o Firebase avisa este celular,
// mesmo com o app fechado. Com o app aberto o Android não mostra o push: mostramos um local.

const ligado = () => PUSH_FIREBASE && Capacitor.isNativePlatform()
const CHAVE = 'lg_push_token'

let iniciado = false
let aoChegar: (() => void) | null = null
let aoTocar: (() => void) | null = null

/** Liga o push (se a permissão de notificações já foi dada) e guarda o token na conta. */
export async function iniciarPush(eventos: { aoChegar: () => void; aoTocar: () => void }) {
  aoChegar = eventos.aoChegar
  aoTocar = eventos.aoTocar
  if (!ligado()) return
  if ((await PushNotifications.checkPermissions()).receive !== 'granted') return
  if (!iniciado) {
    iniciado = true
    await PushNotifications.createChannel({
      id: 'agenda', name: 'Agenda compartilhada', description: 'Quando seu par muda a agenda',
      importance: 4, visibility: 1, vibration: true,
    }).catch(() => {})
    await PushNotifications.addListener('registration', async ({ value }) => {
      localStorage.setItem(CHAVE, value)
      const { error } = await supabase.rpc('registrar_push_token', { p_token: value, p_plataforma: Capacitor.getPlatform() })
      if (error) console.warn('push token', error.message)
    })
    await PushNotifications.addListener('registrationError', (e) => console.warn('push', e.error))
    await PushNotifications.addListener('pushNotificationReceived', async (n) => {
      aoChegar?.()
      await LocalNotifications.schedule({
        notifications: [{
          id: Math.floor(Math.random() * 1_000_000_000), channelId: 'agenda',
          title: n.title ?? 'Agenda', body: n.body ?? '', extra: { tipo: 'agenda-push' },
          // Aviso imediato: não precisa de alarme exato (e assim não abre as Configurações).
          isExactNotification: false,
        }],
      }).catch(() => {})
    })
    await PushNotifications.addListener('pushNotificationActionPerformed', () => aoTocar?.())
  }
  await PushNotifications.register()
}

/** Ao sair da conta: este celular para de receber os avisos dessa conta. */
export async function sairDaConta() {
  const token = localStorage.getItem(CHAVE)
  if (token) {
    await supabase.rpc('remover_push_token', { p_token: token }).then(() => undefined, () => undefined)
    localStorage.removeItem(CHAVE)
  }
  await supabase.auth.signOut()
}
