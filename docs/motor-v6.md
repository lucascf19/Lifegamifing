# Modo RPG (motor v6): energia que se gasta, sono, perfil de cansaço e classes

Status: **etapas 1 a 4 em código** (migrações v21, v22 e v23; a etapa 4 não tem migração). Vale para quem liga o **Modo RPG** (Herói › Modo RPG; antes chamado "motor v5").
Substitui o motor v5 (`docs/motor-v5.md`), que ficou ligado por dias sem efeito perceptível.

## Princípio
HP (corpo) e MP (mente) deixam de ser prêmio e passam a ser **energia**:
- o dia **começa cheio**, conforme o sono;
- as tarefas **gastam** conforme o gasto que a pessoa informa (e, mais tarde, o tipo);
- comer, beber água, pausas e o que descansa a pessoa **recuperam**;
- **nada é bloqueado**: o objetivo é autorregulação, perceber o que cansa de verdade.

O XP continua sendo o prêmio e passa a ter **perdas visíveis**.

## 1. Importância × Gasto (campos separados)
| Campo | Define | Valores |
|---|---|---|
| **Importância** (o "peso" do v5) | XP e o que acontece se não fizer | 1 Leve · 2 Moderado · 3 Alto · 4 Crítico |
| **Gasto** (novo) | quantos pontos de HP/MP isso gasta | número que **a própria pessoa** escolhe (atalhos 0, 5, 10, 15, 20, 30) |

Decisão do usuário: o app não chuta o gasto. A pessoa analisa cada item e cria os próprios padrões.
Itens antigos começam com gasto 0. Vale para hábitos, tarefas e **eventos da agenda** (o evento também diz se cansa corpo, mente ou ambos; vale para o dono do evento).
Exemplo: remédio = importância 4, gasto 0.

## 2. Atraso e falha tiram XP, não energia
Deixar de fazer não gasta energia. Atraso e falha passam a tirar XP (os valores de dano do v5 viram XP).

## 3. Extrato do dia
Lista visível de tudo que mudou, por exemplo:
`+25 XP Lavar louça` · `−10 XP atraso: Ligar banco` · `−15 HP almoço não registrado` · `−15 HP/MP dívida de sono`.
A curva de XP só é recalibrada depois que o extrato estiver na tela.

## 4. Refeições
- O dano começa depois do **horário + tolerância**.
- Cresce com o tempo: até 1 h depois do limite −5, de 1 a 2 h −10, mais de 2 h −15 (máximo).
- "Não vou comer" informado: **um dano só**, o menor (−5), sem crescer. Se já tinha tomado mais antes de avisar,
  o que já foi fica (senão avisar tarde viraria atalho). Confirmado pelo usuário: "1 dano só" = um dano, não 1 ponto.
- Ao marcar depois do limite (horário + 1h), o app pergunta quando a pessoa comeu (`registros.inicio`). No horário (só marcou depois): sem dano nenhum. Atrasado de verdade: o dano some, a recarga é normal e o XP da refeição cai 10% por hora começada depois do limite (até zerar). Vale a partir de 19/12/2026.
- O dano tira **XP e HP** (decidido pelo usuário: não comer cansa o corpo). Em dia de escudo, só HP.
- Tolerância fixa de 60 min sobre o horário de cada refeição (aba Herói › Rotinas). Rotina Refeições desligada = sem dano.
- Nada disso é gravado: sai dos registros (`registros.pulada`, migração v22) + horário + agora (`src/lib/refeicoes.ts`).
  Começa a valer em 2026-12-19 (dias antes não são cobrados).

## 5. Check-in do sono (primeira coisa do dia)
- Barra deslizante 😫 → 😄 que encaixa em 5 pontos: Péssimo 50 · Ruim 62 · Ok 75 · Bom 88 · Ótimo 100 (HP e MP iniciais).
- Embaixo: horário em que dormiu e acordou (preenchido pelo Health Connect quando houver dado; editável).
- Opcional: "acordei com o corpo cansado" / "com a cabeça cansada" → só aquela barra perde mais 15.

### Dívida de sono
Base: Van Dongen et al. 2003 (Sleep 26:117) — restrição crônica acumula prejuízo e a pessoa mal percebe. Por isso conta também as **horas** e não só a sensação.
- Noite **ruim**: barra em Ruim/Péssimo **ou** mais de 1 h abaixo de `meta_sono_h`.
- Noite **boa**: barra em Bom/Ótimo **e** no máximo 30 min abaixo da meta.
- Ruim soma 1, boa tira 1, ok não muda. Máximo 4.
- Cada ponto tira **5 de HP e 5 de MP** no começo do dia (até −20). Piso: começar com pelo menos 30.
- Na tela, explicativo: "🛌 Dívida de sono: 3 noites → −15 hoje. Cada noite boa paga 1."

## 6. Tipos de tarefa e perfil de cansaço
Cada tarefa tem um **tipo**: Físico · Mental · Social · Autocuidado · Descanso.

**Feito na etapa 3** (coluna `categoria` em tarefas e hábitos, migração v23; `missoes.tipo` já existia):
- O tipo vem do título (`src/lib/tipos.ts`): primeiro as correções da pessoa (`config.tipo_palavras`), depois a lista;
  a primeira palavra do título que bate decide ("Marcar dentista" = Mental).
- O tipo preenche o "Cansa": Físico → Corpo, Mental e Social → Mente, Autocuidado e Descanso → Ambos.
- Decisão do usuário: **Autocuidado e Descanso RECUPERAM** o valor que a pessoa põe (o campo vira "Quanto recupera?").
  O valor continua sendo da pessoa; o app não chuta número.
- Corrigir o tipo guarda as palavras do título (≥ 4 letras); corrigir de volta para o tipo da lista apaga a correção.
- Corrigido junto: tarefa que repete passa a herdar o gasto e o tipo na próxima (antes saía com gasto 0).
- Ainda não: o conector MCP mandar o tipo; a tabela por pessoa (etapa 4, aprendizado).
Cada pessoa tem uma **tabela** que diz quanto cada tipo gasta ou recupera de HP e de MP.
(Ex.: Social gasta muito MP para o usuário; para a Irene gasta pouco ou recupera.)

Como o tipo é descoberto, sem digitar nada a mais:
1. lista de palavras (offline, sem custo);
2. o app lembra as correções do usuário (mudou "Ver sogra" para Social → "sogra" fica lembrada);
3. o Claude, pelo conector MCP, pode mandar o tipo ao criar o item.

### Aprendizado (sem IA, por média)
Depois da tarefa, junto com o humor, dois toques que podem ser pulados:
"🧠 a cabeça cansou: menos / o esperado / mais" · "💪 o corpo cansou: menos / o esperado / mais".
**Problema relatado pelo usuário:** um pedido de humor por tarefa é demais; ele fecha a janela sem pensar,
principalmente quando está bem. Isso também distorce o aprendizado (sobram mais respostas dos dias ruins).
Decidido:
- **Uma janela só depois da tarefa**, que mostra o resultado e dá a pergunta opcional:
  "🎉 +25 XP ao custo de apenas 6 HP!" + toques de humor/cansaço.
- Só pergunta enquanto o app ainda aprende aquele tipo (primeiras 5–10 vezes); no máximo **5 por dia**.
- Vale também para as rotinas (refeições, remédios, higiene, sono), cada uma aprendida separadamente:
  rotina também pode cansar ou recuperar. A água não pergunta (é registrada muitas vezes por dia).
- Quando sobram mais tipos aprendendo do que perguntas no dia, pergunta primeiro o tipo com menos respostas.
- **Resumo opcional à noite**: "hoje te cansou mais ou menos do que o app achou?"
- Fechar a janela não conta como resposta.
- **A resposta tem de mudar algo visível na hora**: "Anotado: Social te cansa mais do que eu achava. Da próxima vez: −18 MP em vez de −15."
- Tela "O que te cansa" (Herói): quanto cada tipo gasta ou recupera de você, mudando com o tempo.

**Feito na etapa 4** (`src/lib/aprendizado.ts`, `components/HumorModal.tsx`, `components/Aprendizado.tsx`):
- Decisão do usuário: a resposta ajusta **só aquele item** (o gasto dele), não um fator do tipo.
  "mais" = +20%, "menos" = −20% (arredondado; valores pequenos mudam ao menos 1; sem gasto e "mais" começa em 5).
  Vale já para hoje e daqui para a frente ("A partir de agora: −18 MP em vez de −15 MP").
- Pergunta só os lados que o item usa (Corpo, Mente ou os dois; com os dois, cada lado pesa metade).
  Itens que recuperam perguntam "recarregou menos/o esperado/mais".
- Janela enquanto aprende o item (até 6 respostas por item; tarefa que repete conta pelo título) e no máximo 5 por dia;
  fora disso, só um aviso curto com o resultado. Fechar não conta. Humor continua opcional na mesma janela.
- Rotinas: refeições e higiene aprendem quanto recarregam (`config.recarga`). Remédio e sono não perguntam
  (remédio não mexe na energia; o sono já tem o check-in). Água não pergunta.
- Resumo da noite: depois das 20h, na tela inicial, lista o que foi feito hoje com "menos"/"mais" em cada item.
- Herói › "O que te cansa": o que mais gasta e o que mais recarrega, com quantas respostas cada um já teve.
- Sem o Modo RPG, a pergunta de humor de antes continua igual.

(Plano original, antes da decisão:) O valor do tipo anda ~20% em direção à resposta. Em 5–10 respostas reflete a pessoa.
Limite: não diferencia situações dentro do mesmo tipo e não entende o texto.
Nota: Leikas & Ilmarinen 2017 viram cansaço ~3 h depois de socializar, independente de ser introvertido ou extrovertido; talvez valha perguntar também mais tarde.

## 7. Alerta de excesso
"Previsão do dia": soma do gasto das tarefas de hoje × barra atual.
**Feito na etapa 3**: soma o que ainda falta hoje (hábitos e tarefas pendentes, eventos seus de hoje que ainda não passaram;
Autocuidado/Descanso descontam). Aparece na tela inicial e no formulário da tarefa para hoje, quando passa de HP ou MP atual.
**Animação**: o personagem treme e pisca vermelho quando a energia cai (com "−5 HP" subindo), e brilha quando recupera;
também ao abrir o app, se caiu desde a última vez no mesmo dia (pedido do usuário: "pra pessoa notar que está baixando").
Ex.: "As tarefas de hoje gastam uns 120 de MP e você tem 80. Quer mover alguma?"
Nas primeiras semanas a previsão é grosseira.

## 8. Classes por eixos e mini teste
Formato inspirado nos testes de "16 tipos" (perguntas, resultado em letras, classe sugerida e "não me identifico"),
mas com eixos que mudam o app. Não é apresentado como ciência.
- **Social**: I recarrega sozinho / E recarrega com gente → se Social gasta ou recupera MP.
- **Fôlego**: M mente forte / C corpo forte → qual barra gasta menos.
- (Opcional) **Ritmo**: P planejado / L livre → lembretes e alertas.

Classe = ponto forte + ponto a treinar. Ex. IM (o usuário): mental gasta pouco, Social gasta muito MP,
físico gasta mais HP no começo, e atividade física diária dá **XP de treino** extra; com o uso o custo do físico cai.
Proposta com 2 eixos (4 classes; nomes reaproveitam os atuais e podem mudar):

| Classe | Eixos | Gasta pouco | Gasta mais | Social | Treino (XP extra) |
|---|---|---|---|---|---|
| O Hiperfocado | I + M | Mental (MP) | Físico (HP) | gasta muito MP | atividade física |
| Sentinela da Ordem | I + C | Físico (HP) | Mental (MP) | gasta muito MP | atividade mental |
| O Arquiteto de Fluxos | E + M | Mental (MP) | Físico (HP) | recupera MP | atividade física |
| Explorador do Caos | E + C | Físico (HP) | Mental (MP) | recupera MP | atividade mental |

Com 3 eixos (8 classes), cada uma se divide em Planejado / Livre (lembretes e alertas mais cedo e rígidos × mais soltos).
**Decidido: 8 classes** (os 3 eixos). Quem já usa o app faz o mini teste na atualização
(aviso ao abrir: "As classes mudaram, descubra a sua"), com opção de fazer depois.
**Revisto depois da etapa 5: 4 classes.** Com 8, havia classes que mudavam a mesma coisa:
o eixo Social só decidia se Social gasta ou recupera, e isso passou a ser uma pergunta à parte do teste
e um botão em cada item. Então o Social saiu das classes e ficaram fôlego × ritmo:

| Eixos | id | Classe | Legenda | Desenho |
|---|---|---|---|---|
| M P | planejador | 🧭 O Planejador | cabeça forte · gosta de plano | Organizador (óculos e prancheta) |
| M L | focado | 🔍 O Focado | cabeça forte · vai no embalo | mago de capa vermelha |
| C P | guardiao | 🛡 O Guardião | corpo forte · gosta de plano | guerreiro |
| C L | aventureiro | 🧗 O Aventureiro | corpo forte · vai no embalo | explorador |

As classes antigas e os bônus delas (cristais e XP) saíram (migração v25); cada herói foi para a classe mais próxima.

### O que a classe muda (etapa 5): só pontos de partida, a pessoa altera o que quiser
- **Teste**: 6 perguntas A/B (3 por eixo, maioria decide) + 1 pergunta de preferência social:
  "gastam / recarregam / depende, decido em cada uma". Resultado com nome, legenda e efeitos; "É essa!" ou
  "Não me identifico" (escolhe qualquer uma das 4). Fica em `heroi.config.perfil`.
- **Fôlego**: em item novo, o gasto vem sugerido pelo tipo: o lado forte 8, o fraco 12, os outros tipos 10.
  Só HP/MP; **XP nunca muda por classe**. A sugestão para de mudar quando a pessoa mexe no número.
- **Social**: cada tarefa, hábito e evento tem o botão "Gasta / Recupera" (coluna `recupera`; vazio = automático).
  No automático, Social segue a preferência do teste ("decido em cada um" começa gastando); os outros tipos seguem
  a tabela de tipos (Autocuidado e Descanso recuperam).
- **Ritmo**: tolerância padrão dos itens novos: Planejado 30 min, Livre 1 h (o padrão de antes).
- Sem teste feito, nada muda (gasto sem sugestão, tolerância 1 h).
- Desenhos novos no tema escuro (escolhíveis como personagem): Andarilho, Organizador, Bardo e Capitão.

## Recuperação (etapa 1)
- **Água**: não gasta nem recupera a cada copo; **bater a meta do dia recupera +10 HP uma vez** (recompensa).
- **Refeição e higiene**: recuperam o HP que já gravam.
- **Remédio e sono**: só XP (o sono vira o começo do dia).

## Ideia para depois: efeitos da semana (adaptação)
Relato do usuário: cortar grama o levou à exaustão física e, mesmo dormindo bem, o corpo fica dolorido no dia seguinte,
porque ele não tem costume. Quem treina todo dia sente menos; a primeira semana de academia cansa e depois melhora.
Ideias a pensar (nada decidido):
- esforço físico pesado deixa um "resto" de cansaço de HP no dia seguinte (o check-in "corpo cansado" já captura parte disso);
- o custo de um tipo de atividade cai conforme ela fica frequente na semana (adaptação), e volta a subir se parar;
- isso se liga ao "XP de treino" das classes e ao aprendizado do perfil de cansaço.

## XP e níveis
Ainda não há níveis de verdade. Quando houver, o XP será zerado e recomeçará.
Por enquanto o app grava um **marco interno** (`config.xp_marco`: dia e XP) quando o Modo RPG começa, sem mostrar na tela, para comparar depois.

## 9. Emoções do personagem (todos os temas)
O personagem mostra como está a energia, para ficar visual:

| Estado | Quando | Como aparece |
|---|---|---|
| Radiante | HP e MP ≥ 70 | pulando, sorrindo |
| Bem | os dois ≥ 40 | parado, sorriso leve |
| Corpo cansado | HP < 40 | curvado, gota de suor, se mexe devagar |
| Cabeça cansada | MP < 40 | olhos pesados, espiral ou nuvenzinha |
| Exausto | HP e MP < 25 | sentado/deitado, "Zzz" |
| Com sono | dívida de sono ≥ 2, de manhã | bocejo |

Duas camadas: efeitos comuns a todos (animação e balãozinho) e rosto redesenhado em cada personagem
(bichinhos do claro e, desde a etapa 2, heróis em vetor no escuro e no alienígena — os de pixel art 16x16 eram pequenos
demais para ler a expressão; o usuário liberou sair do retrô, mantendo a cara de RPG). Rosto comum em `components/Rosto.tsx`. As emoções vêm só das barras e do sono,
não do humor registrado (decisão do usuário: o humor serve para aprender e para métricas). Substitui o emoji/frase de `humor()` em `game.ts`.

## 10. Health Connect (Android)
O Google Fit está sendo desativado em 2026; usar o Health Connect.
No celular do usuário (conferido em 2026-12-18):
- **Sono**: fontes Haylou Fun (relógio Haylou Solar Plus 3) e Google Fit.
- **Atividade**: calorias, distância, exercícios, intensidade, passos, velocidade. Fontes: Haylou Fun, o celular, Google Fit, Gym Day, Calisteniapp.

Uso planejado:
- sono → preenche horários do check-in e a dívida de sono (a sensação continua sendo do usuário);
- exercícios (Gym Day, Calisteniapp) → marcam a atividade física do dia sozinhos;
- passos → gasto de HP em dias de muito movimento.
Guardar no Supabase **só resumos** (horário de dormir/acordar, passos do dia, exercícios e duração), autorizado pelo usuário.
Ler pelos totais agregados do Health Connect, que já respeitam a ordem de prioridade das fontes e não contam em dobro.
### Feito na etapa 6
- Plugin `@capgo/capacitor-health` 8.14.1 (o oficial 1.x não lê treinos no Android; os mais novos pedem Capacitor 9).
  minSdk 26. O app pede só leitura de passos, sono e treinos; as outras permissões que o plugin declara são removidas no manifest.
- Tabela `saude_dia` (v26): um resumo por dia. Sincroniza os últimos 7 dias ao abrir/voltar ao app (no máximo a cada 15 min)
  e em Herói › Health Connect › Atualizar agora.
- **Passos** (decisão do usuário: gasta e dá XP): até 6.000 nada; a cada 2.000 acima, −2 HP (máx. −20); bater a meta
  (padrão 8.000, ajustável) dá +10 XP.
- **Treinos** (vira item Físico feito): +25 XP (como Moderado) e −10 HP a cada 30 min; o resumo da noite ajusta esse
  valor (`config.recarga.treino`). O mesmo treino vindo de dois apps conta uma vez (fica o mais longo).
- **Sono**: o check-in da manhã vem com dormir/acordar da noite principal (a sessão mais longa que terminou entre 0h e 16h);
  a qualidade continua sendo da pessoa.
- Política de privacidade atualizada (seção 2) e ligada à tela de permissões do Health Connect.

## Etapas
1. Check-in do sono, dívida de sono e barras que descem; extrato do dia; emoções (camada comum a todos os personagens);
   importância × gasto e atraso/falha tirando XP (adiantados, porque sem o gasto a barra não teria como descer);
   água recupera só ao bater a meta; eventos com gasto; nome "Modo RPG". O check-in substitui a pergunta de humor do dia.
2. Refeições não registradas tirando XP e HP; rosto de cada personagem por emoção.
3. Tipos de tarefa com lista de palavras; alerta de excesso.
4. Aprendizado pelo humor.
5. Mini teste e classes novas.
6. Health Connect.
(As emoções do personagem entram junto com a etapa 1, porque dependem das barras novas.)

## Ver o gasto (depois da etapa 6)
O usuário notou que sem ver o número não dá para dizer se cansou mais ou menos. E todos os itens antigos estavam com gasto 0.
- Ao lado de cada tarefa, hábito e evento (Início, Tarefas, Agenda): "· −10 MP" (ou "+8 HP" se recupera, "sem gasto").
- Janela FEITO!: cada pergunta mostra o previsto ("O corpo cansou (previsto: −5 HP)"). Item sem gasto pergunta
  "Quanto isso te cansou?" com nada / 5 / 10 / 15 / 20, que fica anotado.
- Uma vez por conta, itens sem gasto (tarefas abertas, hábitos, meus eventos de hoje em diante ou que repetem) recebem a
  sugestão (tipo + classe; sem tipo, 10). Na 1ª conclusão de cada um a janela aparece mesmo acima do limite diário e
  diz "Eu sugeri −10 MP para isto. Foi mais ou menos isso?" (`config.gasto_sugerido`, `config.gasto_preenchido_em`).
  O XP de dias passados não muda (a exaustão só gera aviso).
- O extrato de hoje no Início já vem aberto.
