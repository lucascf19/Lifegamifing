// Envia o push de um aviso da agenda do casal (tabela avisos_agenda, migration v14).
// Chamada pelo gatilho do banco (pg_net) com { aviso: <id> }. Sem login (verify_jwt = false):
// ela só entrega um aviso que já existe, ao destinatário certo, uma vez por versão.
//
// Secret necessário: FCM_SERVICE_ACCOUNT = conteúdo do JSON da conta de serviço do Firebase.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@^2.120.0'
import { JWT } from 'npm:google-auth-library@^9.15.0'

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

interface ContaServico { project_id: string; client_email: string; private_key: string }

let conta: ContaServico | null = null
let jwt: JWT | null = null
async function tokenFcm(): Promise<string> {
  if (!conta) conta = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT') ?? 'null')
  if (!conta) throw new Error('Falta o secret FCM_SERVICE_ACCOUNT')
  jwt ??= new JWT({ email: conta.client_email, key: conta.private_key, scopes: ['https://www.googleapis.com/auth/firebase.messaging'] })
  const { token } = await jwt.getAccessToken()
  if (!token) throw new Error('Firebase não devolveu token')
  return token
}

const resp = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return resp(405, { erro: 'Use POST' })
  const { aviso: id } = await req.json().catch(() => ({ aviso: null }))
  if (typeof id !== 'string') return resp(400, { erro: 'Falta o aviso' })

  const { data: aviso, error } = await sb.from('avisos_agenda').select('*').eq('id', id).maybeSingle()
  if (error) return resp(500, { erro: error.message })
  if (!aviso) return resp(404, { erro: 'Aviso não encontrado' })
  // Já enviado nesta versão, ou velho demais: não manda de novo.
  if (aviso.enviado_em && aviso.enviado_em >= aviso.atualizado_em) return resp(200, { ok: true, repetido: true })
  if (Date.now() - new Date(aviso.atualizado_em).getTime() > 15 * 60_000) return resp(200, { ok: true, velho: true })

  const { data: tokens } = await sb.from('push_tokens').select('token').eq('user_id', aviso.para)
  if (!tokens?.length) {
    await sb.from('avisos_agenda').update({ enviado_em: new Date().toISOString() }).eq('id', id)
    return resp(200, { ok: true, semCelular: true })
  }

  const acesso = await tokenFcm()
  const url = `https://fcm.googleapis.com/v1/projects/${conta!.project_id}/messages:send`
  let enviados = 0
  for (const { token } of tokens) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${acesso}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: aviso.titulo, body: aviso.corpo },
          data: { tipo: 'agenda', compromisso: aviso.compromisso_id, acao: aviso.acao },
          android: {
            priority: 'HIGH',
            // Mesmo evento = mesma "tag": o aviso novo troca o anterior na barra.
            notification: { channel_id: 'agenda', tag: 'agenda-' + aviso.compromisso_id },
          },
        },
      }),
    })
    if (r.ok) { enviados++; continue }
    const txt = await r.text()
    // Celular desinstalou o app ou o token venceu: apaga.
    if (r.status === 404 || txt.includes('UNREGISTERED')) await sb.from('push_tokens').delete().eq('token', token)
    else console.error('FCM', r.status, txt)
  }
  await sb.from('avisos_agenda').update({ enviado_em: new Date().toISOString() }).eq('id', id)
  return resp(200, { ok: true, enviados })
})
