# Presépio Digital Projetado

Um presépio tradicional português animado, projetado numa parede à volta de
uma casota real. A animação corre num browser (Chromium), num Raspberry Pi 4
ligado a um projetor, e repete-se num ciclo de **60 minutos** sem emendas
visíveis.

Tudo é local e offline: sem CDNs, sem bibliotecas externas, sem passo de
build. Só HTML, CSS, JavaScript (módulos ES) e um pequeno servidor em Python.

## Arrancar

```sh
python3 server/serve.py
```

Depois abrir **http://127.0.0.1:8765/** no Chromium (F11 para ecrã inteiro).

O servidor é necessário porque o Chromium não lê ficheiros JSON a partir de
`file://`, e é ele que grava a calibração em `config/calibration.json`. Só
escuta em `127.0.0.1`, não faz pedidos para fora e desativa a cache (basta F5
depois de editar a configuração). Opções: `--port`, `--host`, `--verbose`.

Se a raiz do sistema estiver em modo só de leitura (overlay do
`raspi-config`), o servidor recusa gravar a calibração, porque a gravação se
perderia ao reiniciar; nesse caso o browser descarrega o `calibration.json`.

## Primeira vez na parede

1. **Calibrar** (tecla `C`):
   - arrastar os 4 círculos até a imagem ficar direita na parede;
   - ajustar o retângulo amarelo à casota real;
   - `M` → arrastar os pontos ciano para o contorno real da casota (máscara:
     esconde o que passa por trás e marca o telhado, onde acaba o feixe da
     estrela);
   - `M` → arrastar os pontos laranja para a porta/janelas (por onde sai a
     luz da manjedoura);
   - `S` para gravar.
2. **Ver o ciclo depressa**: `F` (60 minutos em 10) ou `1`…`6` para saltar
   para cada momento.
3. **Verificar**: `K` mostra a composição, `L` a agenda do ciclo inteiro,
   `D` o painel de debug.
4. **Medir o desempenho**: `B` (10 s), ou abrir `?minuto=40.4&medir` (o
   momento mais carregado).

Todas as teclas: [docs/TECLAS.md](docs/TECLAS.md).

## O que acontece num ciclo

| Minutos | Momento |
|---|---|
| 0 – 4 | Noite calma: as estrelas aparecem por camadas, a lua nasce |
| 4 – 12 | Os pastores aparecem ao longe, a dormir nas colinas |
| 12 – 13,5 | **Anunciação**: a estrela intensifica-se, o anjo aparece com uma explosão suave de luz, junta-se o coro; os pastores acordam; as janelas da aldeia acendem-se |
| 13,5 – 14,8 | Os pastores descem até à casota |
| 14,9 – 18,2 | **Fogueira**: chamas, faúlhas, fumo, flauta; o fogo baixa e fica a fumegar (os pastores ficam junto à casota até à retirada) |
| 18,2 – 38 | Calma: só a agenda de eventos de ambiente |
| 38 – 41 | **Reis**: a caravana chega pela ponte da aldeia; os Reis ajoelham-se e pousam ouro, incenso e mirra; clímax (~40,3) com a manjedoura e o feixe no máximo |
| 41 – 50 | Calma: pastores e Reis junto à manjedoura |
| 50 – 52 | **Retirada**: todos se afastam e desvanecem |
| 52 – 60 | Só a Sagrada Família, como no início |

## Interações entre personagens (fase 5)

As personagens já não se mexem cada uma no seu canto:

- **Atenção**: Maria, José, o boi, o burro, os pastores e os Reis olham para o
  que acontece (estrela cadente, coruja, anjo, Menino…) e uns para os outros,
  com atrasos diferentes. `A` mostra as linhas de olhar.
- **Mini-cenas** (`cenas.json` + `poses.json`): Maria embala o Menino, passa-o
  a José, José vigia a porta, o Menino estende os bracinhos, o boi e o burro
  aquecem-no com o bafo, o burro quer a palha; os pastores apontam o caminho,
  um é tímido, outro oferece o cordeiro; os Reis olham o Menino, fazem
  reverência e conversam; os camelos espreitam. `J` força a seguinte e
  `?cena=<id>` arranca uma.
- **Aldeia e telhado**: um anjinho pousa na cumeeira e acena; uma criança
  corre até à fonte.

Todas entram na agenda de eventos (zona, peso, frequência, janelas) e são
função do tempo do ciclo, como o resto.

Pelo meio, uma agenda de eventos de ambiente garante que há sempre algo a
acontecer dentro de 30–60 s (estrelas cadentes, coruja, cordeiro fujão,
pirilampos, padeira, lavadeira, viajante…), um de cada vez. A rotação de
temas (noite → crepúsculo → madrugada → contraste, no fim de cada ciclo) existe
mas está desligada (`rodarTemas: false` em `settings.json`).

## Parâmetros no endereço

Juntam-se com `&`: `?minuto=40.4&debug&medir`.

| Parâmetro | Efeito |
|---|---|
| `?minuto=7.5` | começa nesse minuto do ciclo |
| `?tema=crepusculo` | tema do primeiro ciclo |
| `?debug` | painel de debug aberto |
| `?calibrar` | arranca no modo de calibração |
| `?agenda` | vista do ciclo aberta (como `L`) |
| `?composicao` | vista de composição aberta (como `K`) |
| `?medir` | mede o desempenho durante 10 s, 3 s depois de arrancar |
| `?semvida` | sem os efeitos de "vida" (como `V`) |
| `?sem=luzNasFiguras,parallax` | desliga efeitos de `vida.json` em separado |
| `?semceu=nuvens,lua` | desliga elementos do céu (`?semceu=tudo` desliga todos) |
| `?semaldeia` | sem a aldeia |
| `?cena=mariaEmbala&cenat=12` | arranca uma mini-cena logo ao carregar, já no segundo 12 dela (testes) |
| `?olhar` | linhas de olhar visíveis (como a tecla `A`) |
| `?congelar` | pára o relógio (para capturas de ecrã em instantes exatos) |

## Configuração

Tudo o que se afina está em `config/` (JSON comentado: as chaves que começam
por `_` são notas). Detalhes em [docs/CONFIG.md](docs/CONFIG.md).

| Ficheiro | Conteúdo |
|---|---|
| `settings.json` | resolução, temas e rotação, FPS máximo, semente, velocidade do modo rápido |
| `timeline.json` | duração do ciclo e pistas contínuas (estrelas, luzes, feixe) |
| `narrativa.json` | momentos da história (minutos, fases, dependências), regras da agenda, efeitos |
| `eventos.json` | eventos de ambiente: frequência, intervalo mínimo, janelas, zona, peso |
| `scene.json` | posições e tamanhos das figuras (relativos à casota) |
| `cenas.json` | mini-cenas (fase 5): passos, objetos, frequência, janelas, atores |
| `poses.json` | poses de cada personagem (desvios em relação ao repouso) |
| `atencao.json` | para onde cada personagem olha: reações a eventos e momentos, olhares de repouso |
| `vida.json` | movimento orgânico, profundidade, parallax, luz (cada efeito com flag) |
| `ceu.json` | estrelas, Estrela de Belém (cauda, feixe), lua, nuvens, estrelas cadentes |
| `aldeia.json` | aldeia: zonas, percursos, figuras, vento, luz das aberturas |
| `themes/*.json` | cores e brilhos de cada tema |
| `calibration.json` | cantos da projeção, casota, máscara e aberturas (gravado com `S`) |

## Estrutura

```
index.html, css/       página e estilos
config/                tudo o que se afina (JSON)
docs/                  TECLAS.md, CONFIG.md
server/serve.py        servidor local (só biblioteca standard do Python)
src/main.js            arranque, teclas e ciclo de desenho (ordem das camadas)
src/core/              relógio, linha do tempo, narrativa, agenda de eventos,
                       atenção (olhares), mini-cenas, ruído periódico, temas,
                       "vida", layout, matemática
src/figures/           figuras em path SVG, por partes (família, animais,
                       visitantes, aldeões)
src/render/            camadas: céu, lua, nuvens, Estrela de Belém, estrelas
                       cadentes, aldeia, colinas, anjo, procissões, realizadores
                       dos pastores (fogueira) e dos Reis (presentes), casota,
                       pirilampos, aves
src/ui/                calibração (homografia, máscara), debug, agenda,
                       composição
```

## Princípios

- **A cena é uma função do tempo.** `t = tempo decorrido mod duração do
  ciclo`; tudo o que se vê é calculado a partir de `t`, sem estado
  acumulado. Saltar, acelerar e a emenda fim→início funcionam por
  construção.
- **Tudo é periódico no ciclo**: oscilações, ruído suave, partículas e a
  agenda. Dentro do ciclo nada se repete de forma mecânica; no fim volta
  exatamente ao início. Com a mesma semente, o mesmo minuto mostra sempre o
  mesmo.
- **Nada se aloca por frame** e o DOM não muda durante a animação: o que é
  estático é pré-desenhado em canvas fora do ecrã, as partículas têm número
  fixo. Pode correr dias seguidos.
- **Posições relativas à casota**: ao recalibrar, tudo acompanha.
- **Projetor fraco e de baixa resolução**: formas largas, brilhos suaves,
  nada de detalhe fino nem luz intermitente rápida. Nada é mais brilhante do
  que a manjedoura e a Estrela de Belém.
