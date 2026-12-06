# CLAUDE.md — Presépio Digital Projetado

Animação de um presépio português projetada numa parede à volta de uma casota
real (Raspberry Pi 4 + projetor fraco e de baixa resolução, offline). Ver
`README.md` para o que é e como corre; `docs/CONFIG.md` e `docs/TECLAS.md`
para configuração e teclas.

## Comunicação

- O utilizador escreve em **português europeu (pt-PT)**. Responder, escrever
  comentários no código, notas nos JSON e documentação em pt-PT.
- Os pedidos grandes chegam como especificações ("Fase N: …") que pedem um
  **plano curto e aprovação antes de implementar**. Respeitar isso: rever o
  código, propor arquitetura/decisões (com recomendação) e esperar. Depois
  de aprovado, implementar em entregas testáveis, com um commit por entrega.
- No fim de cada fase: resumir o que mudou, parâmetros a afinar e desempenho
  medido (dizer claramente que as medições do PC são só referência; as que
  contam são as do Pi, feitas pelo utilizador com `B` ou `?medir`).

## Regras técnicas (não quebrar)

- **Sem dependências externas, sem rede, sem build.** HTML + CSS + módulos ES
  + `server/serve.py` (só biblioteca standard). Perguntar antes de
  acrescentar qualquer dependência.
- **A cena é uma função pura do tempo do ciclo** (`t` em `[0, duração)`).
  Nada de estado acumulado entre frames (nada de física com estado, molas,
  `Math.random()` em execução). Variação = `Noise`/`Wobble`/`Flicker`
  (`src/core/noise.js`) ou `hash01` com semente.
- **Tudo periódico no ciclo**: frequências via `loopFrequency(período,
  cycleSeconds)` calculadas no construtor (nunca assumir 3600 s); ruído com
  `cycleSeconds`; partículas com vidas que dividem o ciclo (`count =
  round(ciclo/vida)`); nuvens/reflexos com número inteiro de voltas. A emenda
  fim→início tem de ser invisível.
- **Zero alocações por frame**: sem closures, arrays, objetos ou strings
  criados em `draw()`/`frame()` (nem `.find(() => …)`, nem template strings
  para chaves). Poses e objetos de estado reutilizados; cores pré-calculadas
  em `setTheme`/construção. Sprites e camadas estáticas em canvas fora do
  ecrã, refeitos só quando `layout.version` ou o tema mudam.
- **Desempenho no Pi**: preferir `drawImage` de sprites a gradientes por
  frame; canvas extra só quando necessário (ex.: luz nas figuras), com
  limiar para não o pagar sem efeito.
- **Hierarquia de brilho**: nada mais brilhante do que a manjedoura e a
  Estrela de Belém; aldeia e fundo mais escuros/azulados (perspetiva
  atmosférica). Sem flashes nem luz intermitente rápida.
- **A casota é física**: o plano da casota nunca se mexe (parallax 0); nada
  da aldeia na zona central; posições sempre relativas à casota
  (`layout.px/py/size`). A máscara e as aberturas vêm de `calibration.json`.
- **Tudo o que se afina vai para `config/*.json`**, com notas `_chave` em
  pt-PT, e cada efeito/elemento novo tem flag `ativo`. Documentar em
  `docs/CONFIG.md` (e teclas novas em `docs/TECLAS.md`).
- **Temas**: papéis de cor novos têm de ir para os 4 temas (`noite`,
  `madrugada`, `contraste` com cor; `crepusculo` usa `padrao` = silhueta).
  Magenta no ecrã = papel em falta.
- **Eventos**: os novos entram na agenda (`config/eventos.json`, lidos via
  `events.get(nome).at(t)`), com zona e peso; os momentos da história estão
  em `config/narrativa.json` e são lidos com `narrative.state(id, t)`.
- **Mini-cenas e olhares (Fase 5)**: as cenas (`config/cenas.json` +
  `poses.json`) são sequências de passos que somam **desvios de pose** por
  cima das micro-animações (nunca estado); cada cena é um evento da agenda
  `cena_<id>` (zona, peso, `atores`, `maxPorCiclo`, `janelas`, `requer`,
  `ignoraPausa`). O olhar (`core/attention.js`, `atencao.json`) é função pura
  do tempo: agenda por ciclo (semente + ciclo) e cabeça com limites.
  Poses de procissão são repostas em cada frame (`resetPose`).
- Não quebrar o modo de calibração nem a regra dos 30–60 s.

## Arquitetura (onde mexer)

- `src/main.js`: criação dos renderizadores, teclas, ordem das camadas no
  `frame()` (de trás para a frente).
- `src/core/`: `clock` (ciclo, nº de ciclos), `timeline` (pistas, incluindo
  as derivadas da narrativa), `narrative` (momentos com entrada/ação/saída),
  `events` (agenda pré-calculada por ciclo), `noise`, `themes` (rotação e
  mistura), `vida` (flags da Fase 1 e câmara), `layout` (casota, máscara,
  telhado), `config` (carrega todos os JSON).
- `src/figures/`: figuras como paths SVG por partes, com `pivot`, `group`
  (rodam juntas), `parent` (cadeia) e `anchors` (`figureAnchor`); `drawFigure(ctx, fig, style, x, y, h, flip,
  pose)` com `pose._corpo` (corpo inteiro) e `pose.<id>` (rot, dx, dy, sy, sx, kx).
- `src/core/cenas.js` (`SceneBook`/`SceneDirector`): poses, objetos
  transportáveis (o Menino), olhares e vapor por passo; `grupo` da cena
  (`casota` no `holy-family.js`, `pastores` em `shepherds.js`, `reis` em
  `magi.js`) diz quem a aplica. `core/attention.js`: pontos de interesse
  registados por frame (`setPoint`) e olhares por personagem.
- `src/render/`: uma classe por camada com `setTheme(theme)` e `draw(...)`.
  `procession.js` é genérico (andar, profundidade, follow-through) e é
  conduzido por "realizadores" (`shepherds.js`, `magi.js`) ligados à
  narrativa.
- `src/ui/`: calibração (homografia + edição de máscara/aberturas), HUD
  (debug, agenda `L`, medição `B`), composição (`K`).

## Verificar alterações

- Sintaxe: `for f in $(find src -name '*.js'); do node --check $f; done` e
  `python3 -m json.tool` em cada `config/*.json`.
- Lógica pura (ruído, narrativa, agenda, timeline) testa-se em Node,
  importando os módulos de `src/core/`.
- Visual: Chromium headless (`chromium --headless=new --screenshot=… 
  --virtual-time-budget=2500 "http://127.0.0.1:PORTA/?minuto=X"`).
  **O utilizador costuma ter o seu servidor a correr na porta 8765 com a
  calibração real**: testar numa cópia do projeto no diretório temporário
  (scratchpad), noutra porta (`server/serve.py --port 8766`), e nunca gravar
  nem alterar o `config/calibration.json` dele.
- Desempenho no PC: `?minuto=X&medir` com `--enable-gpu` e
  `--enable-logging=stderr` (procurar `[medição]`); os números variam muito
  entre corridas — repetir e comparar intercalado.

## Git

- Um commit por entrega/fase, mensagem em pt-PT, com a linha
  `Co-Authored-By` pedida pelo sistema.
- **Nunca incluir alterações do utilizador a `config/calibration.json`**
  num commit sem ele pedir (é a calibração da parede dele).
- `git push` (remoto `origin`, GitHub) só quando o utilizador pedir.
- Tags `marco-N` só quando ele aprovar a etapa.
