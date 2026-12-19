# Personagem no Rive: o que montar para encaixar no LifeGaming

Este é o "contrato" entre o arquivo `.riv` e o app. Se os nomes abaixo estiverem iguais (letras, acentos,
maiúsculas), o app liga tudo sozinho. Se algo não existir no editor do jeito descrito, anote o que fez no lugar
e me avise: eu adapto o app.

## 1. Quadro (Artboard)
- **Nome:** `Heroi`
- **Tamanho:** quadrado, `500 × 500`.
- **Posição:** pés no centro de baixo, encostando na borda de baixo. Cabeça ocupando uns 45–50% da altura.
- **Canto de cima à direita livre** (o app põe o balãozinho da emoção ali; se você fizer balões dentro do Rive, me avise
  que eu desligo os do app).
- **Fundo transparente** (nada atrás do boneco).

## 2. Desenho
- Desenhe em **vetor dentro do Rive** (use o boneco do Gemini só como modelo, numa camada que você apaga no final).
  Imagem PNG importada não troca de cor.
- Separe em grupos com estes nomes (ajuda nos passos 4 e 5):
  - `corpo` (pescoço, braços, mãos: cor de pele)
  - `cabeca` (rosto: cor de pele) com `olhos`, `sobrancelhas`, `boca` dentro
  - `camiseta`, `calca`, `tenis`
  - `cabelos` (um grupo filho por estilo: `cabelo_curto`, `cabelo_longo`, …)
  - `barbas` (um grupo filho por estilo: `barba_cheia`, …)
- Esqueleto (bones) para tronco, cabeça e braços, para dar pra respirar e curvar.

## 3. Animações (timelines)
| Nome | Tipo | O que faz |
|---|---|---|
| `parado` | loop, ~3 s | respira (peito sobe e desce), balança leve |
| `piscar` | uma vez, ~0,2 s | fecha e abre os olhos |
| `bem` | loop | rosto normal, respiração calma |
| `radiante` | loop | sorrisão, pulinho ou brilho |
| `corpo` | loop | corpo cansado: ombros caídos, curvado, gota de suor |
| `cabeca` | loop | cabeça cansada: olhos em espiral, cabeça balançando |
| `exausto` | loop | olhos fechados, triste, quase caindo / deitado |
| `sono` | loop | bocejando, olhos fechando |
| `dano` | uma vez, ~0,5 s | treme e pisca vermelho (perdeu HP/MP) |
| `cura` | uma vez, ~0,6 s | brilha (recuperou HP/MP) |

As emoções são as mesmas do app hoje (ver `EMOCOES` em `src/lib/sono.ts`).

## 4. Dados (View Model) — o app escreve aqui
- **Nome do View Model:** `Heroi`, com uma instância padrão.
- **Propriedades:**

| Nome | Tipo | Valores |
|---|---|---|
| `emocao` | Enum | `bem`, `radiante`, `corpo`, `cabeca`, `exausto`, `sono` |
| `dano` | Trigger | disparado quando perde energia |
| `cura` | Trigger | disparado quando recupera energia |
| `cor_camiseta` | Color | |
| `cor_calca` | Color | |
| `cor_pele` | Color | |
| `cor_cabelo` | Color | vale para cabelo e barba |
| `cabelo` | Enum | `nenhum`, `curto`, `longo`, … (um por estilo que você desenhar) |
| `barba` | Enum | `nenhuma`, `cheia`, … |

- **Ligações (binds):** preenchimento da camiseta → `cor_camiseta`; calça → `cor_calca`; todas as partes de pele →
  `cor_pele`; todos os cabelos e barbas → `cor_cabelo`.
- **Cabelo e barba:** cada estilo só aparece quando `cabelo`/`barba` tem aquele valor. Não confirmei qual recurso do
  editor faz isso do jeito mais simples (talvez Solo, ou condição na máquina de estados mexendo na opacidade);
  use o que funcionar e me conte qual foi.

## 5. Máquina de estados
- **Nome:** `Estado`
- **Camada 1 — emoção:** começa em `bem`; transições de qualquer estado para cada emoção quando `emocao` muda para ela
  (transição suave de ~0,3 s).
- **Camada 2 — respiração/piscar:** `parado` sempre em loop, e `piscar` de vez em quando (a cada 3–5 s).
- **Camada 3 — efeitos:** `dano` e `cura` tocam uma vez quando o trigger dispara, por cima do resto.

## 6. Exportar
- No editor: exportar para runtime (`.riv`). No plano grátis o arquivo sai com uma tela de abertura do Rive;
  para tirar, só no plano pago.
- Me mande o `.riv` (e, se der, o link do arquivo no Rive para eu ver os nomes).

## 7. Teste antes de mandar
No próprio editor, mude `emocao` para cada valor, dispare `dano` e `cura`, troque as cores e os estilos.
Se tudo reage ali, vai reagir no app.
