# LifeGaming v2

App de rotina e agenda gamificado (RPG de bolso), feito para quem tem TDAH.

**Stack:** Vite + React + TypeScript · Supabase (login e banco) · Capacitor (app Android, lembretes locais).

## Telas
- **Início** — status do herói (HP = corpo, MP = mente, XP/nível), o que é *agora* e o *próximo* compromisso, missões de hoje.
- **Agenda** — compromissos com hora e lembrete + missões de rotina com horário, dia a dia.
- **Missões** — Rotina (repete) e Jornada (uma vez; ao concluir, +25% XP por 24h).
- **Perfil** — estatísticas, últimos 7 dias, recompensa da semana, lembretes.
- **Financeiro** — contas fixas mensais (v12): um registro por conta por mês, vencimento no próximo dia útil bancário (feriados em `src/lib/financeiro.ts`), atrasadas/próximas/pagas, resumo do mês e histórico. Atrasadas e as de hoje aparecem no topo do Início. Contas compartilhadas com a parceria (v13): os dois veem e editam, só o dono apaga; cada mês pode ter "quem pagou" ou ser dividido em partes; o resumo mostra quanto cada um pagou, por tipo.

## Regras do jogo
- Fácil/Média/Difícil = 10/25/50 XP e +10/+15/+25 de energia.
- HP e MP começam o dia em 40 e sobem com o que você faz (máx. 100).
- XP, HP e MP **nunca ficam guardados**: são calculados da tabela `conclusoes`.
  Marcar = inserir, desmarcar = apagar. Por isso a pontuação não dessincroniza.

## Rodar
```bash
npm install
npm run dev            # navegador
npm run android        # build + copia para o projeto Android
cd android && ./gradlew assembleDebug   # gera android/app/build/outputs/apk/debug/app-debug.apk
```
Banco: migrações em `supabase/migrations/`.

## Conector de IA (Claude, Gemini…)
A IA anota e conclui itens no LifeGaming por um servidor MCP: `supabase/functions/mcp/`
(Edge Function do Supabase). Ferramentas: `ver_dia`, `buscar`, `criar_tarefa`, `criar_habito`,
`criar_evento`, `criar_lembrete`, `concluir`, `desmarcar`, `editar_tarefa`, `editar_habito`,
`habito_no_dia` (pular/mover só num dia), `editar_evento`, `editar_lembrete`, `apagar`. Tudo roda com o login da pessoa (OAuth 2.1 do
Supabase Auth), então as regras RLS e o cálculo de XP são os mesmos do app.

- Endereço para colar na IA: `https://jvcxkriotebdqadjeysg.supabase.co/functions/v1/mcp`
- Página de autorização: `pagina-login/` → GitHub Pages (`npm run pagina` gera `dist-pages/`).
- Supabase (uma vez): Authentication › OAuth Server ligado, *Authorization Path* `/oauth/consent`,
  *Allow Dynamic OAuth Apps* ligado; Site URL `https://lucascf19.github.io/Lifegamifing`;
  chaves JWT assimétricas (Settings › JWT Keys); função publicada com *Verify JWT* desligado
  (ela mesma confere o token).
- Testes das datas: `deno test supabase/functions/mcp/datas_test.ts`.
- Teste da migração v12 (RLS) num Postgres local: ver `supabase/tests/v12_financeiro.sql`.

## Avisos da agenda do casal (push)
Quando um dos dois cria, muda, apaga ou passa um evento, o outro recebe um push (mesmo com o app fechado).
Gatilho em `compromissos` (migração v14) → tabela `avisos_agenda` → `pg_net` chama a função
`supabase/functions/push-agenda/` → Firebase Cloud Messaging. O app guarda o token do celular em `push_tokens`.

Para ligar (uma vez):
1. Firebase: app Android `com.lifegaming.app`; o `google-services.json` vai em `android/app/`.
2. Supabase › Edge Functions › Secrets: `FCM_SERVICE_ACCOUNT` = JSON da conta de serviço do Firebase.
3. Aplicar a migração v14 (ela cria o segredo `push_agenda_segredo` no Vault) e publicar `push-agenda` com *Verify JWT* desligado: a função só aceita chamadas com o cabeçalho `x-push-segredo` certo.
4. Em `src/lib/projeto.ts`, `PUSH_FIREBASE = true` (sem o google-services.json o app fecha ao registrar o push).

Teste da v14 num Postgres local: ver o topo de `supabase/tests/v14_avisos_agenda.sql`.

## Notas (v18)

Aba **📝 Notas**, estilo Keep: notas de texto e listas com checkbox, com cor, fixar, arquivar e busca. Cada nota pode ser
compartilhada com a parceria (os dois editam e marcam; só o dono apaga ou desliga) e atualiza na hora pelo Realtime.
Uma tarefa pode ter uma nota ligada (`tarefas.nota_id`): botão ✅ na nota e 📝 no resumo da tarefa.
No conector: `ver_notas`, `nota`, `itens_da_nota`, `ligar_nota` (e `nota_id` em criar/editar tarefa).
Teste da v18 num Postgres local: `supabase/tests/v18_notas.sql`.
