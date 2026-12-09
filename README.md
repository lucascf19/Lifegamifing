# LifeGaming v2

App de rotina e agenda gamificado (RPG de bolso), feito para quem tem TDAH.

**Stack:** Vite + React + TypeScript · Supabase (login e banco) · Capacitor (app Android, lembretes locais).

## Telas
- **Início** — status do herói (HP = corpo, MP = mente, XP/nível), o que é *agora* e o *próximo* compromisso, missões de hoje.
- **Agenda** — compromissos com hora e lembrete + missões de rotina com horário, dia a dia.
- **Missões** — Rotina (repete) e Jornada (uma vez; ao concluir, +25% XP por 24h).
- **Perfil** — estatísticas, últimos 7 dias, recompensa da semana, lembretes.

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
