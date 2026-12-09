import { Capacitor } from '@capacitor/core'
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications'
import type { Compromisso, Missao } from './types'

// Lembretes locais (funcionam sem internet, no próprio celular).
// Toda vez que os dados mudam, apagamos tudo e agendamos de novo — simples e sem duplicatas.

const nativo = () => Capacitor.isNativePlatform()

/** ID numérico estável a partir de um texto (o Android exige int32). */
function idDe(texto: string): number {
  let h = 0
  for (let i = 0; i < texto.length; i++) h = (Math.imul(31, h) + texto.charCodeAt(i)) | 0
  return Math.abs(h) % 2_000_000_000
}

export async function pedirPermissao(): Promise<boolean> {
  if (!nativo()) return false
  const p = await LocalNotifications.checkPermissions()
  if (p.display === 'granted') return true
  const r = await LocalNotifications.requestPermissions()
  return r.display === 'granted'
}

export async function permissaoAtual(): Promise<'granted' | 'denied' | 'prompt' | 'web'> {
  if (!nativo()) return 'web'
  const p = await LocalNotifications.checkPermissions()
  return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt'
}

let canalCriado = false

export async function reagendarLembretes(missoes: Missao[], compromissos: Compromisso[]) {
  if (!nativo()) return
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return

  if (!canalCriado) {
    await LocalNotifications.createChannel({
      id: 'lembretes', name: 'Lembretes', description: 'Compromissos e missões com horário',
      importance: 5, visibility: 1, vibration: true,
    })
    canalCriado = true
  }

  const pend = await LocalNotifications.getPending()
  if (pend.notifications.length) {
    await LocalNotifications.cancel({ notifications: pend.notifications.map((n) => ({ id: n.id })) })
  }

  const agora = Date.now()
  const lista: LocalNotificationSchema[] = []

  for (const c of compromissos) {
    const quando = new Date(c.inicio).getTime() - c.lembrete_min * 60_000
    if (quando <= agora) continue
    const hora = new Date(c.inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    lista.push({
      id: idDe('c' + c.id),
      channelId: 'lembretes',
      title: `📅 ${c.titulo}`,
      body: c.lembrete_min ? `Começa às ${hora} (em ${c.lembrete_min} min)${c.local ? ' · ' + c.local : ''}` : `Agora! ${c.local ?? ''}`,
      schedule: { at: new Date(quando), allowWhileIdle: true },
    })
  }

  for (const m of missoes) {
    if (m.tipo !== 'rotina' || !m.horario || m.arquivada) continue
    const [hh, mm] = m.horario.split(':').map(Number)
    const dias = m.dias.length ? m.dias : [0, 1, 2, 3, 4, 5, 6]
    for (const d of dias) {
      lista.push({
        id: idDe('m' + m.id + d),
        channelId: 'lembretes',
        title: `⚔ Missão: ${m.titulo}`,
        body: 'Hora da missão de rotina. Bora ganhar XP!',
        // weekday do plugin: 1 = domingo … 7 = sábado
        schedule: { on: { weekday: d + 1, hour: hh, minute: mm }, allowWhileIdle: true },
      })
    }
  }

  if (lista.length) await LocalNotifications.schedule({ notifications: lista.slice(0, 400) })
}
