import { Capacitor } from '@capacitor/core'
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications'
import type { Agua, Compromisso, Conclusao, Dose, Heroi, MetaRecompensa, Missao, Remedio, Tarefa } from './types'
import { inicioPeriodo, proximoPeriodo } from './recompensas'
import { ocorreEm } from './repete'
import { isoDia, somaDias } from './dates'
import { cfg, horarioNoDia, ligada, rotinaDoDia } from './game'
import { OPCOES_ADIAR } from './adiar'
import { AVISOS, limiteDe } from './motor'
import { motorLigado, regraNoDia } from './motorApp'
import { diaDoAviso, semDiasDeEscudo } from './escudoAvisos'
import { proximoAlarmePasso, textoIntervalo } from './passos'

// Lembretes locais (funcionam sem internet, no próprio celular).
// Toda vez que os dados mudam, apagamos tudo e agendamos de novo — simples e sem duplicatas.

const nativo = () => Capacitor.isNativePlatform()
const CANAL = 'lembretes'
const TIPO_REMEDIO = 'REMEDIO'
const TIPO_TAREFA = 'TAREFA'
const TIPO_PASSO = 'PASSO' // passo a passo: Feito (marca o passo) / +15 min
const TIPO_AGENDA = 'AGENDA' // compromissos, missões e refeições: Feito / +15 min
const SONECA_MIN = 15

/** ID numérico estável a partir de um texto (o Android exige int32). */
function idDe(texto: string): number {
  let h = 0
  for (let i = 0; i < texto.length; i++) h = (Math.imul(31, h) + texto.charCodeAt(i)) | 0
  return Math.abs(h) % 2_000_000_000
}

/**
 * Agenda respeitando a permissão de "alarmes no horário exato".
 * Desde a troca de USE_EXACT_ALARM por SCHEDULE_EXACT_ALARM (exigência da Play Store para apps que
 * não são despertador nem calendário), o Android 14+ começa com essa permissão negada. Sem este
 * cuidado, o plugin abriria a tela de Configurações a cada agendamento. Assim: com permissão, toca
 * na hora exata; sem permissão, o Android entrega com alguns minutos de folga. O usuário libera em
 * Herói › Ajustes ou na tela de permissões.
 */
async function agendar(notifications: LocalNotificationSchema[]) {
  let exato = false
  try { exato = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted' } catch { exato = false }
  await LocalNotifications.schedule({ notifications: notifications.map((n) => ({ ...n, isExactNotification: exato })) })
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

let preparado = false
let rotuloAdiar = 'amanhã'
async function preparar(adiar?: string) {
  if (!preparado) {
    await LocalNotifications.createChannel({
      id: CANAL, name: 'Lembretes', description: 'Compromissos, missões, remédios e água',
      importance: 5, visibility: 1, vibration: true,
    })
  }
  if (preparado && (adiar === undefined || adiar === rotuloAdiar)) return
  if (adiar !== undefined) rotuloAdiar = adiar
  await LocalNotifications.registerActionTypes({
    types: [
      {
        id: TIPO_REMEDIO,
        actions: [
          { id: 'tomei', title: '💊 Tomar agora' },
          { id: 'adiar', title: '⏳ Mais 30 min' },
          { id: 'pular', title: '✕ Não vou hoje' },
        ],
      },
      {
        id: TIPO_TAREFA,
        actions: [
          { id: 'feito', title: '✔ Feito' },
          { id: 'adiar', title: rotuloAdiar === '…' ? '⏭ Adiar…' : `⏭ Adiar (${rotuloAdiar})` },
        ],
      },
      {
        id: TIPO_PASSO,
        actions: [
          { id: 'feito', title: '✔ Feito' },
          { id: 'soneca', title: `⏰ +${SONECA_MIN} min` },
        ],
      },
      {
        id: TIPO_AGENDA,
        actions: [
          { id: 'feito', title: '✔ Feito' },
          { id: 'soneca', title: `⏰ +${SONECA_MIN} min` },
        ],
      },
    ],
  })
  preparado = true
}

function notifRemedio(r: Remedio, horario: string, dia: string, at: Date, id: number, adiado = false): LocalNotificationSchema {
  return {
    id,
    channelId: CANAL,
    actionTypeId: TIPO_REMEDIO,
    title: `${adiado ? '⏳' : '💊'} Hora do remédio: ${r.nome}`,
    body: `${r.dose ?? 'Tomar agora'} · ${horario.slice(0, 5)}${r.estoque !== null && r.estoque < r.estoque_alerta ? ` · ⚠ restam ${r.estoque}` : ''}`,
    // Fica na barra até escolher uma opção
    ongoing: true,
    autoCancel: false,
    extra: { remedioId: r.id, horario, dia, adiado },
    schedule: { at, allowWhileIdle: true },
  }
}

export const idDose = (remedioId: string, dia: string, horario: string) => idDe('r' + remedioId + dia + horario.slice(0, 5))
export const idAdiado = (remedioId: string, dia: string, horario: string) => idDe('adiado' + remedioId + dia + horario.slice(0, 5))

/** Tira da barra as notificações daquela dose (quando marcada no app). */
export async function limparNotifDose(remedioId: string, dia: string, horario: string) {
  if (!nativo()) return
  const ids = [{ id: idDose(remedioId, dia, horario) }, { id: idAdiado(remedioId, dia, horario) }]
  await LocalNotifications.cancel({ notifications: ids }).catch(() => {})
  // (no plugin 8.3, cancel não tira da barra uma que já apareceu)
  await LocalNotifications.removeDeliveredNotifications({ notifications: ids.map((x) => ({ ...x, title: '', body: '' })) }).catch(() => {})
}

/** Tira da barra a notificação de uma tarefa (concluída/adiada no app). */
export async function limparNotifTarefa(tarefaId: string) {
  if (!nativo()) return
  const ids = [{ id: idDe('t' + tarefaId) }, { id: idDe('soneca' + idDe('t' + tarefaId)) }]
  await LocalNotifications.removeDeliveredNotifications({ notifications: ids.map((x) => ({ ...x, title: '', body: '' })) }).catch(() => {})
}

interface DadosLembrete {
  heroi: Heroi | null
  missoes: Missao[]
  conclusoes?: Pick<Conclusao, 'missao_id' | 'dia'>[]
  compromissos: Compromisso[]
  remedios: Remedio[]
  doses: Pick<Dose, 'remedio_id' | 'dia' | 'horario'>[]
  agua: Agua[]
  tarefas: Tarefa[]
  /** Dias de escudo (folga do app): nada toca nesses dias. */
  escudos?: string[]
  metas?: MetaRecompensa[]
}

export async function reagendarLembretes(d: DadosLembrete) {
  if (!nativo()) return
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return
  const modo = cfg(d.heroi?.config).adiar_para
  await preparar(OPCOES_ADIAR.find((o) => o.id === modo)?.curto ?? 'amanhã')

  // ⚠ O plugin TIRA DA BARRA uma notificação visível quando agendamos outra com o mesmo id.
  // Era isso que fazia as notificações sumirem: o app reagenda tudo a cada abertura/ação.
  // Então: o que está visível agora não é cancelado nem reagendado.
  // Escudo ligado hoje: limpa a barra também (o dia é de folga).
  const escudos = new Set(d.escudos ?? [])
  if (escudos.has(isoDia())) await LocalNotifications.removeAllDeliveredNotifications().catch(() => undefined)
  const visiveis = new Set((await LocalNotifications.getDeliveredNotifications().catch(() => ({ notifications: [] as { id: number }[] }))).notifications.map((n) => n.id))
  const pend = await LocalNotifications.getPending()
  // Mantém os "adiados"/sonecas (um remédio adiado 30 min não pode sumir).
  const apagar = pend.notifications.filter((n) => {
    const x = (n.extra ?? {}) as { adiado?: boolean; soneca?: boolean }
    // Adiados/sonecas ficam, a não ser que caiam num dia de escudo.
    const diaEscudo = escudos.has(diaDoAviso(n as { schedule?: { at?: Date | string } }) ?? '')
    return (diaEscudo || !(x.adiado || x.soneca)) && !visiveis.has(n.id)
  })
  if (apagar.length) await LocalNotifications.cancel({ notifications: apagar.map((n) => ({ id: n.id })) })

  const agora = new Date()
  const lista: LocalNotificationSchema[] = []

  // Compromissos (os que repetem: próximas 3 semanas)
  for (const c of d.compromissos) {
    const base = new Date(c.inicio)
    const diaBase = isoDia(base)
    for (let k = 0; k < (c.repete ? 21 : 1); k++) {
      const dia = c.repete ? somaDias(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()), k) : base
      if (c.repete && !ocorreEm(c.repete, c.repete_dias ?? [], diaBase, isoDia(dia))) continue
      const ini = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), base.getHours(), base.getMinutes())
      const quando = ini.getTime() - c.lembrete_min * 60_000
      if (quando <= agora.getTime()) continue
      const hora = ini.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      lista.push({
        id: idDe('c' + c.id + (c.repete ? isoDia(dia) : '')), channelId: CANAL,
        actionTypeId: TIPO_AGENDA, autoCancel: false,
        extra: { tipo: 'compromisso', ref: c.id, dia: isoDia(dia) },
        title: `📅 ${c.titulo}`,
        body: c.lembrete_min ? `Começa às ${hora} (em ${c.lembrete_min} min)${c.local ? ' · ' + c.local : ''}` : `Agora! ${c.local ?? ''}`,
        schedule: { at: new Date(quando), allowWhileIdle: true },
      })
    }
  }

  // Tarefas com data e hora: avisa na hora
  for (const t of d.tarefas) {
    if (t.concluida_em || !t.data_limite || !t.hora) continue
    const [y, mo, dd] = t.data_limite.split('-').map(Number)
    const [hh, mm] = t.hora.split(':').map(Number)
    const ini = new Date(y, mo - 1, dd, hh, mm)
    if (ini.getTime() <= agora.getTime()) continue
    lista.push({
      id: idDe('t' + t.id), channelId: CANAL,
      actionTypeId: TIPO_TAREFA, autoCancel: false,
      extra: { tipo: 'tarefa', ref: t.id },
      title: `📜 ${t.titulo}`,
      body: t.duracao_min ? `Hora de começar · ${t.duracao_min} min` : 'Hora desta tarefa!',
      schedule: { at: ini, allowWhileIdle: true },
    })
  }

  // Passo a passo: "avisar X min depois do anterior" (só o próximo passo que falta)
  for (const t of d.tarefas) {
    const a = proximoAlarmePasso(t)
    if (!a || a.quando.getTime() <= agora.getTime()) continue
    lista.push({
      id: idDe('passo' + a.passo.id), channelId: CANAL,
      actionTypeId: TIPO_PASSO, autoCancel: false,
      extra: { tipo: 'passo', ref: a.passo.id, tarefa: t.id },
      title: `📋 Hora de: ${a.passo.titulo}`,
      body: `${t.titulo} · ${textoIntervalo(a.passo.intervalo_min!)} depois de "${a.anterior.titulo}"`,
      schedule: { at: a.quando, allowWhileIdle: true },
    })
  }

  // Missões de rotina com horário: uma por dia nos próximos 7 dias, respeitando
  // "não vou hoje" / "mudar só esta vez" e pulando as já feitas.
  const feitasM = new Set((d.conclusoes ?? []).filter((c) => c.missao_id).map((c) => c.missao_id! + c.dia))
  // Toda missão com horário lembra na hora. Motor v5: também avisa a tolerância acabando.
  const v5 = motorLigado(d.heroi?.config)
  for (const m of d.missoes) {
    if (m.tipo !== 'rotina' || m.arquivada) continue
    for (let k = 0; k < 7; k++) {
      const dia = somaDias(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()), k)
      const iso = isoDia(dia)
      const h = horarioNoDia(m, iso)
      if (!h || !rotinaDoDia(m, iso) || feitasM.has(m.id + iso)) continue
      const [hh, mm] = h.split(':').map(Number)
      const at = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), hh, mm)
      if (at.getTime() <= agora.getTime()) continue
      lista.push({
        id: idDe('m' + m.id + iso), channelId: CANAL,
        actionTypeId: TIPO_AGENDA, autoCancel: false,
        extra: { tipo: 'missao', ref: m.id, dia: iso },
        title: `⚔ Missão: ${m.titulo}`,
        body: 'Hora da missão de rotina. Bora ganhar XP!',
        schedule: { at, allowWhileIdle: true },
      })
      if (!v5) continue
      const regra = regraNoDia(m, iso)
      const extras: [string, Date, string][] = []
      if (regra.peso >= AVISOS.pesoMinAlerta) {
        const lim = limiteDe(iso, regra)
        for (const min of AVISOS.antesDoLimite) extras.push([`lim${min}`, new Date(lim.getTime() - min * 60_000), `Faltam ${min} min de tolerância.`])
      }
      for (const [k, quando, body] of extras) {
        if (quando.getTime() <= agora.getTime()) continue
        lista.push({
          id: idDe('m' + k + m.id + iso), channelId: CANAL,
          actionTypeId: TIPO_AGENDA, autoCancel: false,
          extra: { tipo: 'missao', ref: m.id, dia: iso },
          title: `⏳ ${m.titulo}`, body,
          schedule: { at: quando, allowWhileIdle: true },
        })
      }
    }
  }

  // Remédios: uma notificação por dose nos próximos 7 dias (pula as já marcadas).
  // Fica presa na barra com Tomar agora / Mais 30 min / Não vou hoje.
  const feitas = new Set(d.doses.map((x) => x.remedio_id + x.dia + x.horario.slice(0, 5)))
  for (const r of d.remedios) {
    for (let k = 0; k < 7; k++) {
      const dia = somaDias(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()), k)
      const iso = isoDia(dia)
      for (const h of r.horarios) {
        if (feitas.has(r.id + iso + h.slice(0, 5))) continue
        const [hh, mm] = h.split(':').map(Number)
        const at = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), hh, mm)
        if (at.getTime() <= agora.getTime()) continue
        lista.push(notifRemedio(r, h, iso, at, idDose(r.id, iso, h)))
      }
    }
    if (r.estoque !== null && r.estoque < r.estoque_alerta && r.horarios.length) {
      const amanha9 = somaDias(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 9), agora.getHours() >= 9 ? 1 : 0)
      lista.push({
        id: idDe('e' + r.id), channelId: CANAL,
        title: `⚠ ${r.nome} está acabando`,
        body: `Restam ${r.estoque}. Abra Herói › Remédios e toque em “Definir compra”.`,
        schedule: { at: amanha9, allowWhileIdle: true },
      })
    }
  }

  // Água: a cada N horas entre início e fim, nos próximos 3 dias.
  // Hoje: só se a meta ainda não foi batida.
  const h = d.heroi
  if (h && h.agua_lembrete_h > 0 && ligada(h.config, 'agua')) {
    const bebidoHoje = d.agua.filter((a) => a.dia === isoDia()).reduce((s, a) => s + a.ml, 0)
    const [ih, im] = h.agua_inicio.split(':').map(Number)
    const [fh, fm] = h.agua_fim.split(':').map(Number)
    for (let k = 0; k < 3; k++) {
      if (k === 0 && bebidoHoje >= h.meta_agua_ml) continue
      const base = somaDias(agora, k)
      const fim = new Date(base.getFullYear(), base.getMonth(), base.getDate(), fh, fm)
      for (let t = new Date(base.getFullYear(), base.getMonth(), base.getDate(), ih, im); t <= fim; t = new Date(t.getTime() + h.agua_lembrete_h * 3600_000)) {
        if (t <= agora) continue
        lista.push({
          id: idDe('a' + t.toISOString()), channelId: CANAL,
          title: '💧 Hora de beber água',
          body: k === 0 ? `Hoje: ${bebidoHoje} de ${h.meta_agua_ml} ml.` : 'Um copo agora = +HP.',
          schedule: { at: t, allowWhileIdle: true },
        })
      }
    }
  }

  // Refeições e hora de dormir (rotinas fixas)
  if (h) {
    const c = cfg(h.config)
    if (ligada(h.config, 'refeicao') && c.lembrar_refeicoes) {
      const nomes = { cafe: '☕ Café da manhã', almoco: '🍽 Almoço', jantar: '🍲 Jantar' } as const
      for (const k of ['cafe', 'almoco', 'jantar'] as const) {
        const [hh, mm] = c.refeicoes[k].split(':').map(Number)
        // Uma por dia (não "todo dia"), para o escudo conseguir pular o dia de folga.
        for (let i = 0; i < 7; i++) {
          const dia = somaDias(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()), i)
          const at = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), hh, mm)
          if (at <= agora) continue
          lista.push({
            id: idDe('ref' + k + isoDia(dia)), channelId: CANAL,
            actionTypeId: TIPO_AGENDA, autoCancel: false,
            extra: { tipo: 'refeicao', ref: k },
            title: `${nomes[k]}`, body: 'Hora de comer. Registre no app e ganhe HP!',
            schedule: { at, allowWhileIdle: true },
          })
        }
      }
    }
    if (ligada(h.config, 'sono') && c.lembrar_dormir) {
      const [hh, mm] = c.dormir.split(':').map(Number)
      const m30 = (hh * 60 + mm - 30 + 1440) % 1440
      for (let i = 0; i < 7; i++) {
        const dia = somaDias(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()), i)
        const at = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), Math.floor(m30 / 60), m30 % 60)
        if (at <= agora) continue
        lista.push({
          id: idDe('dormir' + isoDia(dia)), channelId: CANAL,
          title: '🌙 Hora de desacelerar', body: `Daqui a 30 min é hora de dormir (${c.dormir}). Larga a tela aos poucos.`,
          schedule: { at, allowWhileIdle: true },
        })
      }
    }
  }

  // Recompensas: quando a semana (ou o mês) vira, avisa para ver como foi e renovar ou trocar.
  for (const periodo of ['semana', 'mes'] as const) {
    const atual = inicioPeriodo(periodo, isoDia(agora))
    if (!(d.metas ?? []).some((m) => m.periodo === periodo && m.inicio === atual)) continue
    const [y, mo, dd] = proximoPeriodo(periodo, atual).split('-').map(Number)
    lista.push({
      id: idDe('rec' + periodo + atual), channelId: CANAL,
      title: periodo === 'semana' ? '🎁 A semana acabou!' : '🏆 O mês acabou!',
      body: periodo === 'semana'
        ? 'Veja como foi e escolha: renovar as recompensas ou trocar por outras.'
        : 'Veja quantas semanas boas você fez e renove ou troque as recompensas do mês.',
      schedule: { at: new Date(y, mo - 1, dd, 9, 0), allowWhileIdle: true },
    })
  }

  const novas = semDiasDeEscudo(lista, escudos).filter((n) => !visiveis.has(n.id))
  if (novas.length) await agendar(novas.slice(0, 400))
}

/** Cronômetro da tarefa: aviso de "tempo esgotado". Marcado como soneca para o reagendamento não apagar. */
export async function agendarFimCronometro(tarefaId: string, titulo: string, fim: Date) {
  if (!nativo()) return
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return
  await preparar()
  const id = idDe('cron' + tarefaId)
  await LocalNotifications.cancel({ notifications: [{ id }] }).catch(() => undefined)
  await agendar([{
      id, channelId: CANAL, autoCancel: true,
      extra: { tipo: 'tarefa', ref: tarefaId, soneca: true },
      title: `⏱ Tempo esgotado: ${titulo}`,
      body: 'O cronômetro acabou. Já terminou ou ficou pronto?',
      schedule: { at: fim, allowWhileIdle: true },
    }])
}

export async function cancelarFimCronometro(tarefaId: string) {
  if (!nativo()) return
  const id = idDe('cron' + tarefaId)
  await LocalNotifications.cancel({ notifications: [{ id }] }).catch(() => undefined)
  await LocalNotifications.removeDeliveredNotifications({ notifications: [{ id, title: '', body: '' }] }).catch(() => undefined)
}

export type AcaoDose = 'tomei' | 'pular' | 'abrir'
export type TipoNotif = 'tarefa' | 'passo' | 'compromisso' | 'missao' | 'refeicao'
export type AoAgirItem = (tipo: TipoNotif, ref: string, acao: 'feito' | 'adiar' | 'abrir', dia: string) => void

let aoAgirItem: AoAgirItem | null = null
/** Botões das notificações de tarefa/compromisso/missão/refeição. */
export function ouvirAcoesItens(fn: AoAgirItem) { aoAgirItem = fn; return () => { if (aoAgirItem === fn) aoAgirItem = null } }

/** Escuta os botões da notificação de remédio. "Mais 30 min" é resolvido aqui mesmo. */
export async function ouvirAcoesRemedio(aoAgir: (remedioId: string, dia: string, horario: string, acao: AcaoDose) => void): Promise<() => void> {
  if (!nativo()) return () => {}
  const h = await LocalNotifications.addListener('localNotificationActionPerformed', async (a) => {
    const extra = (a.notification.extra ?? {}) as { remedioId?: string; horario?: string; dia?: string; tipo?: TipoNotif; ref?: string }
    if (extra.tipo && extra.ref) {
      const diaItem = extra.dia ?? isoDia()
      if (a.actionId === 'soneca') {
        await preparar()
        await agendar([{
            ...a.notification,
            id: idDe('soneca' + a.notification.id),
            channelId: CANAL, actionTypeId: extra.tipo === 'passo' ? TIPO_PASSO : TIPO_AGENDA, autoCancel: false,
            title: a.notification.title?.startsWith('⏰') ? a.notification.title : `⏰ ${a.notification.title ?? ''}`,
            extra: { ...extra, dia: diaItem, soneca: true },
            schedule: { at: new Date(Date.now() + SONECA_MIN * 60_000), allowWhileIdle: true },
          }])
      } else {
        aoAgirItem?.(extra.tipo, extra.ref, a.actionId === 'feito' ? 'feito' : a.actionId === 'adiar' ? 'adiar' : 'abrir', diaItem)
      }
      return
    }
    if (!extra.remedioId || !extra.horario) return
    const dia = extra.dia ?? isoDia()
    if (a.actionId === 'tomei') aoAgir(extra.remedioId, dia, extra.horario, 'tomei')
    else if (a.actionId === 'pular') aoAgir(extra.remedioId, dia, extra.horario, 'pular')
    else if (a.actionId === 'adiar') {
      await preparar()
      await agendar([{
          ...a.notification,
          id: idAdiado(extra.remedioId, dia, extra.horario),
          channelId: CANAL,
          actionTypeId: TIPO_REMEDIO,
          ongoing: true,
          autoCancel: false,
          title: a.notification.title?.startsWith('⏳') ? a.notification.title : `⏳ ${(a.notification.title ?? 'Remédio').replace(/^💊 /, '')}`,
          extra: { ...extra, dia, adiado: true },
          schedule: { at: new Date(Date.now() + 30 * 60_000), allowWhileIdle: true },
        }])
    } else {
      // Tocou no corpo da notificação: abre o app perguntando o que fazer
      aoAgir(extra.remedioId, dia, extra.horario, 'abrir')
    }
  })
  return () => { h.remove() }
}
