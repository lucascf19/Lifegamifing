# Motor v5: peso, tolerância, exaustão e escudo

Status: **teste, desligado por padrão.** Para ligar: Herói › Ajustes › 🎯 Pontuação e ajuda.

## Princípio
HP, MP e XP do dia são **recalculados a partir dos eventos** (conclusões, tarefas, água, doses, registros)
mais as regras de cada missão (`missao_regras`). Nenhum saldo mutável é salvo.
O cálculo é feito por funções puras em `src/lib/motor.ts` (testes em `motor.test.ts`).
`src/lib/motorApp.ts` converte os dados do app para o motor.

## Dados (migration `20261210_v5_motor_peso_tolerancia.sql`)
| Onde | Campo | Observação |
|---|---|---|
| missoes, tarefas | `energia` aceita `'ambos'` | padrão das missões passa a ser `mp` |
| missoes, tarefas | `peso` 1–4 | backfill: missões ← dificuldade; tarefas ← prioridade (1→3, 2→2, 3→1) |
| missoes, tarefas | `tolerancia_min` 0–1440 | padrão 60 |
| missao_regras | histórico das regras por dia | trigger grava quando energia, peso, horário ou tolerância mudam; editar hoje não reescreve o passado |
| conclusoes, tarefas | `feito_em` | "fiz no horário, só esqueci de marcar" |
| heroi.config | `ajuda`, `motor_v5_desde` | o escudo não tem tabela de saldo: o saldo é derivado |

## Regras (valores propostos, ajustáveis em `motor.ts`)
| Peso | XP | Energia ganha | Dano por atraso | Dano por falha | Fator no escudo |
|---|---|---|---|---|---|
| 1 Leve | 10 | 10 | 3 | 5 | 0 |
| 2 Moderado | 25 | 15 | 6 | 10 | 0 |
| 3 Alto | 50 | 25 | 10 | 20 | ½ |
| 4 Crítico | 80 | 30 | 15 | 35 | 1 |

- **Limite** = horário + tolerância. Sem horário, o limite é o fim do dia + tolerância.
- **No prazo**: o ganho é integral.
- **Atrasada** (feita depois do limite): o ganho é integral, mas há dano de atraso.
- **Falhou** (não feita até o limite): dano de falha, lançado no momento do limite.
- **Pular** (não vou hoje) libera os pesos 1–3. O peso 4 não pode ser pulado.
- **Ambos** divide meio a meio; quando o valor é ímpar, o HP leva a sobra.
- **Exaustão**: com HP abaixo de 30, os ganhos de MP rendem metade. O XP das missões de mente também rende metade.
- **Escudo**:
  - toda segunda-feira o saldo volta a pelo menos 1;
  - cada 5 dias consistentes dão +1, até no máximo 2;
  - no dia do escudo, o dano é multiplicado pelo fator da tabela e a recompensa da semana não avança.
- **Tarefas sem data** nunca falham: só entram no cálculo quando são concluídas.

## Nível de ajuda (só muda lembretes e alertas, nunca os pontos)
| | Leve | Moderado | Intenso |
|---|---|---|---|
| Lembra missões de peso | só 4 | todos | todos, e também 15 min antes |
| Aviso antes de estourar | não | 30 min (peso ≥ 3) | 60 e 15 min (peso ≥ 2) |
| Refeições e sono | não | sim | sim |

## Interface
- **Início**:
  - as barras de HP e MP vêm do motor;
  - chips 🛡 com o saldo de escudos e 😵 quando exausto;
  - até 2 alertas aparecem na caixa de diálogo que já existe;
  - o botão "Usar escudo" só aparece em dia difícil;
  - em "Hoje pela frente", cada item mostra "⏳ tolerância: X" ou "✖ estourou".
- **Formulário de missão e de tarefa**:
  - Recupera: Corpo / Mente / Ambos;
  - Peso: 4 botões que mostram o XP e quanto custa não fazer;
  - a tolerância fica recolhida numa linha.
- **Ajustes**: um item "Pontuação e ajuda", com o motor v5 (teste) e o nível de ajuda.

## Implantação
1. Aplicar a migration no Supabase (SQL Editor). Ela só adiciona: a v4.3 continua funcionando.
2. Publicar o app e ligar o motor v5 em Ajustes. A contagem começa no dia em que for ligado.
3. Fase 2 (não feita): o banco para de gravar o XP de missões e tarefas. Até lá, o app soma a diferença (`xpAjuste`) ao `xp_total`.
