// Conector do LifeGaming para IAs (Claude, Gemini…), no padrão MCP.
// Endereço: https://<projeto>.supabase.co/functions/v1/mcp
//
// Login: OAuth 2.1 do próprio Supabase Auth. A IA manda a pessoa para a página de
// consentimento (GitHub Pages, pasta pagina-login/), a pessoa entra com a conta do
// LifeGaming e autoriza. Cada chamada chega com o token dessa pessoa, e o banco
// aplica as mesmas regras (RLS) do app.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

import { createMcpHandler, McpServer } from 'npm:@modelcontextprotocol/server@^2.5.0'
import { pipeline } from 'npm:@supabase/middleware@^1.0.0'
import { withOAuthProtectedResource, withSupabase } from 'npm:@supabase/server@^1.10.0'
import { erro, ferramentas } from './ferramentas.ts'

const INSTRUCOES =
  'LifeGaming é o app de rotina e agenda (gamificado, estilo RPG) de uma pessoa com TDAH. ' +
  'Use as ferramentas para anotar na hora o que ela disser (tarefa, hábito, evento ou lembrete) e para marcar coisas como feitas. ' +
  'Datas e horas são do horário de Brasília. Na dúvida entre tipos: coisa para fazer = tarefa; ' +
  'algo com hora marcada e lugar = evento; rotina que repete = hábito; data só para lembrar (aniversário) = lembrete. ' +
  'Também dá para editar, apagar, desmarcar e mudar um hábito só num dia, como no app. ' +
  'Para concluir, editar ou apagar, ache o id com ver_dia ou buscar. Antes de apagar, confirme com a pessoa. ' +
  'Responda curto e confirme o que foi feito.'

Deno.serve(
  pipeline(
    [withOAuthProtectedResource(), withSupabase({ auth: 'user' })],
    async (req, { supabase, userClaims }) => {
      // Só as coisas da própria pessoa (o banco também deixa ver os eventos do parceiro na agenda do casal).
      const eu = userClaims!.id
      const handler = createMcpHandler(() => {
        const server = new McpServer({ name: 'lifegaming', version: '1.0.0' }, { instructions: INSTRUCOES })
        for (const [nome, f] of Object.entries(ferramentas)) {
          server.registerTool(
            nome,
            {
              title: f.titulo,
              description: f.descricao,
              inputSchema: f.entrada,
              annotations: {
                readOnlyHint: 'somenteLeitura' in f,
                destructiveHint: 'destrutivo' in f,
                idempotentHint: 'somenteLeitura' in f || 'idempotente' in f,
                openWorldHint: false,
              },
            },
            // deno-lint-ignore no-explicit-any
            async (args: any) => {
              try {
                // deno-lint-ignore no-explicit-any
                return await (f.rodar as any)(supabase, args, eu)
              } catch (e) {
                console.error(nome, e)
                return erro('Não consegui: ' + (e as Error).message)
              }
            },
          )
        }
        return server
      })
      return handler.fetch(req)
    },
  ),
)
