# Configuração

Tudo o que se afina está em `config/`. Depois de editar, basta **F5**: o
servidor desativa a cache. Se um JSON tiver um erro (uma vírgula a mais, por
exemplo), aparece um ecrã vermelho com o nome do ficheiro e a linha.

As chaves que começam por `_` (`"_nota"`, `"_brilho"`…) são só comentários e
o programa ignora-as.

## `settings.json`: geral

| Chave | Significado |
|---|---|
| `resolucao.largura` / `altura` | resolução interna do desenho. Usar a resolução **nativa** do projetor |
| `tema` | tema do primeiro ciclo depois de arrancar (`noite`, `crepusculo`, `madrugada` ou `contraste`) |
| `temas` | temas disponíveis, **pela ordem da rotação** (um ficheiro por tema em `config/themes/`) |
| `rodarTemas` | `true`: no fim de cada ciclo passa ao tema seguinte (1-2-3-4-1…); `false`: fica sempre em `tema` |
| `transicaoTemaSeg` | duração da transição suave entre temas (60 s), metade antes e metade depois da emenda |
| `transicaoPassos` | em quantos degraus a transição é aplicada (40); mais = mais suave, mas refaz os brilhos mais vezes |
| `brilhoGlobal` | 0–1, escurece tudo por igual |
| `fpsMaximo` | limite de FPS (30 poupa o Pi; 0 = sem limite) |
| `minutoInicial` | onde começa o ciclo ao arrancar |
| `velocidadeRapida` | multiplicador da tecla F (6 = ciclo de 60 min em 10 min) |
| `semente` | muda a disposição das estrelas e os momentos dos eventos aleatórios |
| `debugAoArrancar` | mostra o overlay de debug logo ao arrancar |

## `timeline.json`: linha do tempo

- `fases`: nomes e minutos de início, usados pelo debug e pelas teclas 1–5.
- `pistas`: cada pista é uma lista de pontos `[minuto, valor]`. Entre pontos
  o valor muda suavemente. Um terceiro elemento `"linear"` (`[10, 1, "linear"]`)
  torna a transição seguinte linear em vez de suave.
- **O ciclo é circular:** depois do último ponto, o valor volta suavemente ao
  do primeiro ponto até ao fim do ciclo. Por isso a emenda nunca salta, e não é
  preciso repetir o ponto do minuto 0 no fim.
- `duracaoMinutos`: duração do ciclo (hoje 60). Ao mudá-la, ajustar também os
  minutos das pistas e das fases, os `inicio` e `acaoSeg` de `colinas` em
  `narrativa.json`, as `janelas` de `bandoAves` em `eventos.json` e, em
  `ceu.json`, a lua (`inicioMin`/`fimMin`/`fadeMin`), a `chuva` e as
  `voltasPorCiclo` (nuvens e raios da estrela: números inteiros, e
  proporcionais ao ciclo para manterem a velocidade). As durações em segundos
  (momentos, eventos) não mudam: o ciclo maior só acrescenta calma entre eles.

| Pista | O que controla |
|---|---|
| `estrelas` | fração de estrelas visíveis: aparecem por camadas (frente, meio, fundo) |
| `feixe` | força do feixe da Estrela de Belém até ao telhado |
| `reforcoEstrela` | reforço do brilho da estrela nos momentos-chave |
| `estrelaBelem` | intensidade da Estrela de Belém |
| `luzManjedoura` | brilho à volta do Menino |
| `anjo` | presença do anjo (0 = invisível, 1 = presente; aparece e desaparece suavemente) |
| `pastores`, `magos` | progresso das procissões: 0 = fora do ecrã, 1 = no lugar. Quando a pista sobe, entram; quando desce, viram-se e saem |

## `scene.json`: posições

Todas as posições são **relativas à casota** marcada na calibração. Se a
casota mudar de sítio ou de tamanho, tudo a acompanha.

- `x`: 0 = lado esquerdo da casota, 1 = lado direito. 0.5 = centro, −1 =
  uma largura de casota à esquerda.
- `y`: 0 = topo da casota, 1 = base. Valores negativos ficam acima.
- `altura`: altura da figura em frações da altura da casota.
- `espelhar`: vira a figura horizontalmente.

Outras chaves: `horizonte` (linha do chão) e `estrelaBelem` (posição e
tamanho). As estrelas do céu estão em `ceu.json`.

| Bloco | O que tem |
|---|---|
| `sagradaFamilia` | `maria`, `jose`, `manjedoura` |
| `animais` | `boi` e `burro` (deitados atrás da manjedoura); `mostrar: false` esconde um |
| `microAnimacoes.intensidade` | multiplica os movimentos lentos das figuras (0 = paradas) |
| `anjo` | posição dos pés (`x`, `y`), `altura`, `espelhar` |
| `coruja` | coruja pousada na casota: `x`, `y` (patas; y 0 = topo da casota), `altura`, `mostrar`. Ajustar `y` ao telhado real |
| `bandoAves` | `tamanho` de cada pássaro (fração da altura da imagem), `mostrar` |
| `pastores`, `magos` | procissões (ver abaixo) |

### Procissões (`pastores`, `magos`)

- `pista`: pista da linha do tempo que controla o progresso.
- `lado`: `esquerda` ou `direita`, o lado do ecrã por onde entram e saem.
- `passoSeg`: duração de um passo, em segundos (o camelo dá passos 1,7× mais
  lentos e em passo travado; o cão, passos mais curtos, a trote).
- `corridaCao` (só `pastores`): distância das corridas ocasionais do cão.
- `membros`: lista de figuras. `figura` é uma de `pastor1` (com cajado),
  `pastor2` (com lanterna), `pastor3` (mais velho, com um cordeiro aos
  ombros), `ovelha`, `cao`, `mago1` (ouro), `mago2` (incenso), `mago3`
  (mirra), `camelo`. Para tirar uma figura, apagar a linha dela. `x`, `y` e `altura` são a posição **final**, junto à
  casota. `atraso` (0 a 0.9) faz essa figura chegar mais tarde e sair mais
  cedo. As figuras com `y` maior ficam à frente.
- O espaço livre ao lado da casota depende da calibração. Se uma figura
  ficar cortada pela borda, aproximar o seu `x` de 0 (esquerda) ou de 1
  (direita), ou reduzir a `altura`.

## `ceu.json`: céu vivo (fase 2)

Cada elemento tem `ativo` para o ligar/desligar em separado. Os mais úteis
para afinar na parede:

| Bloco | Parâmetros principais | O que faz |
|---|---|---|
| `estrelas` | `camadas` (quantidade, raio, brilho, cintilarSeg, cintilacao por camada), `cores`, `intensidadeCor`, `halo`, `cruz`, `margemCasota`, `raioLivreEstrela` | três camadas de estrelas com tons subtis; as da frente com halo e cruz. Sempre as mesmas posições (semente) |
| `rotacao` | `grausMax` (1.5), `centro` | o campo de estrelas roda devagar e volta à posição inicial no fim do ciclo |
| `estrelaBelem.raiosRotativos` | `quantidade`, `comprimento`, `brilho`, `voltasPorCiclo` | raios longos e finos a rodar à volta do núcleo |
| `estrelaBelem.cauda` | `comprimento`, `largura`, `brilho`, `particulas`, `vidaSeg` | cauda de cometa para a casota, com partículas a cair |
| `estrelaBelem.feixe` | `intensidade` (0.38), `larguraBase`, `larguraTopo` | cone de luz até ao telhado real (força ao longo do tempo: pista `feixe`) |
| `estrelaBelem.reforco` | 0.6 | quanto a pista `reforcoEstrela` aumenta o brilho nos momentos-chave |
| `lua` | `fase` (cheia/crescente/minguante), `iluminada`, `tamanho`, `inicioMin`/`fimMin`/`fadeMin`, `arco`, `atenuarPertoEstrela` | nasce à direita, faz um arco e põe-se à esquerda; invisível na emenda |
| `nuvens` | `camadas` (quantidade, voltasPorCiclo, escala, opacidade, altura), `bordaIluminada`, `alcanceLuz` | véus translúcidos que tapam as estrelas e acendem a borda perto da lua/estrela |
| `estrelasCadentes` | `comprimento`, `duracaoSeg`, `angulo`, `espessura`, `brilho` | variação das avulsas (a frequência está em `eventos.json` → `estrelaCadente`) |
| `chuva` | `minuto` (13.2), `duracaoSeg` (30), `quantidade` (12) | chuva de estrelas uma vez por ciclo |

Pistas novas em `timeline.json`: `feixe` (força do feixe) e `reforcoEstrela`
(anunciação ~minuto 3.8 e chegada dos Reis ~10.6). A pista `estrelas` faz as
camadas aparecerem por ordem: frente, meio, fundo.

Nos temas: `nuvens` (`cor`, `opacidade`, `corBorda`) e `lua` (`cor`,
`corSombra`, `corHalo`, `brilho`).

Para medir o custo de cada elemento: `?semceu=nuvens`, `?semceu=estrelas`,
`?semceu=feixe,cauda`, `?semceu=tudo` (junto com `?medir`).

## `vida.json`: movimento, profundidade e luz (fase 1)

Cada bloco tem `ativo` para o ligar/desligar em separado; a tecla **V**
desliga todos de uma vez (com tudo desligado, a cena fica como no marco 2).
O ficheiro está comentado; os parâmetros mais úteis para afinar na parede:

| Bloco | Parâmetros principais | O que faz |
|---|---|---|
| `variacao` | `derivaPeriodo`, `derivaAmplitude` | ruído suave em vez de senos fixos: cada figura tem o seu ritmo, que deriva |
| `respiracao` | `amplitude` (0.012), `periodoSeg` | o corpo sobe e desce ligeiramente |
| `gestos` | `inclinacaoMaria`, `pesoJose`, `cabecaBurro`, `excesso` | gestos ocasionais (frequência em `eventos.json`) |
| `andar` | `balanco`, `rotacaoTronco`, `pesoMagos`, `pesoCamelos` | balanço do andar; Magos e camelos mais pesados |
| `seguimento` | `atrasoSeg`, `amortecimentoSeg`, `intensidade` | cabeça, capa, cajado, lanterna e presentes seguem o corpo com atraso |
| `profundidade` | `escalaLonge`, `elevacaoLonge`, `corNevoa`, `nevoaLonge`, `brilhoLonge`, `lentidaoLonge` | quem chega vem de longe: pequeno, alto, azulado, mais lento |
| `parallax` | `amplitudePx` (5), `periodoSeg`, `planos` | deriva lenta dos planos de trás; **a casota (plano 0) nunca se mexe** |
| `luz` | `tremeluzir`, `velocidade` | tremeluzir com ruído na manjedoura e lanternas; pulsação irregular da estrela |
| `brilhoLargo` | `intensidade`, `raio`, `estrelasFortes` | halo largo e suave nas luzes e nas estrelas maiores |
| `luzNasFiguras` | `intensidade`, `cor`, `raio` | a luz da manjedoura pinta as figuras próximas |

Se o Pi ficar lento, os candidatos a desligar primeiro são `luzNasFiguras`
(desenha a casota num canvas à parte) e `brilhoLargo` (halos grandes).
Medir com a tecla **B** antes e depois.

## `narrativa.json`: a história do ciclo (fase 3)

**Momentos guiados** (`momentos`), por ordem, com o ciclo de 60 minutos:

| # | id | Minutos | O que acontece |
|---|---|---|---|
| 1 | `colinas` | 4.0 – 12.0 | os pastores aparecem a dormitar nas colinas |
| 2 | `anunciacao` | 12.0 – 13.5 | a estrela intensifica-se, o anjo aparece com uma explosão suave de luz, junta-se o coro, os pastores acordam e acalmam, os anjos desvanecem |
| 3 | `caminhada` | 13.5 – 14.8 | os pastores descem das colinas até à casota |
| 4 | `fogueira` | 14.9 – 18.2 | acendem a fogueira; um aquece-se, outro toca flauta; o fogo baixa e fica a fumegar |
| 5 | `reis` | 38.0 – 41.0 | a caravana chega de longe, os Reis desmontam, ajoelham-se e pousam os presentes; clímax; levantam-se |
| 6 | `retirada` | 50.0 – 52.0 | pastores e Reis afastam-se e desvanecem; fica só a Sagrada Família |

O `acaoSeg` de `colinas` tem de chegar até ao início da anunciação (os
pastores dormem até lá). Cada momento tem `inicio` (minuto) ou `depoisDe` + `atrasoSeg`, e as fases
`entradaSeg`, `acaoSeg`, `saidaSeg`. `pausaAmbiente: true` suspende os
eventos aleatórios (anunciação e Reis); `contaComoAcontecimento: false` não
conta para a regra dos 30–60 s. No `reis`: `climaxSeg` (quando a manjedoura e
o feixe ficam no máximo) e `intervaloReisSeg` (entre cada Rei se ajoelhar).
Se um momento acabar depois de `margemFimMin` antes do fim, aparece um aviso.

**Agenda** (`agenda`): `silencioMaxSeg` (45: força um evento pequeno),
`maxSimultaneos` (1: um sítio de cada vez), `fimSemEventosMin` (0.6: nada novo
no fim do ciclo), `novaAgendaPorCiclo` (cada ciclo diferente, mas
reproduzível).

**Efeitos**: `efeitos` (fogueira: `faulhasMax`, `fumoMax`, `notasMax`,
`brasas`, `tremeluzir`, `luzFiguras`, `alcanceLuz`, `fumo`, `limiarLuz`) e
`efeitosReis` (`ouro`, `incenso`, `mirra`, `incensoMax`, `luzClimax`).

Na `scene.json`: `colinas`, `fogueira` (posição/tamanho), `pastores.origem`
(`colinas`), `magos.origem` (`longe`) com `magos.longe` e `magos.ajoelhar`,
`anjo.coro` e `anjo.explosao`, `pirilampos.maximo`.

Pistas derivadas (não se escrevem no `timeline.json`): `anjo`, `pastores`,
`magos`, `reforcoEstrela`, `climax`.

## `eventos.json`: eventos aleatórios (ambiente)

A agenda é calculada no início de cada ciclo com a semente e estas regras.
Campos de cada evento: `ativo`, `mediaSeg` (intervalo médio),
`intervaloMinSeg`, `duracaoSeg` (número ou `[mín, máx]`), `zona` (`ceu`,
`casota`, `telhado`, `esquerda`, `direita`, `perto`), `peso` (`micro`,
`pequeno`, `medio`), `janelas` (`[[minIni, minFim], …]`), `requer`
(`ceuVisivel`, `rebanhoEmCena`, `pastoresNasColinas`, `pastoresNoLugar`,
`reisNoLugar`), `forcavel`.

| Evento | Peso | O que acontece |
|---|---|---|
| `estrelaCadente` | pequeno | estrela cadente (aspeto em `ceu.json`) |
| `bandoAves` | pequeno | bando de pássaros ao longe |
| `menino` | pequeno | a manjedoura brilha mais e Maria inclina-se |
| `boiCabeca` / `boiAbana` | pequeno | o boi levanta / abana a cabeça |
| `burroCabeca` / `burroZurra` | pequeno | o burro baixa a cabeça / "zurra" (cabeça para cima) |
| `corujaVira` / `corujaVoa` | pequeno | a coruja vira a cabeça / levanta voo e volta |
| `pirilampos` | pequeno | pirilampos a vaguear junto à casota |
| `caoCorre` | pequeno | o cão dá uma corrida curta |
| `cordeiroFujao` | pequeno | um cordeiro foge aos saltinhos, a mãe olha, ele volta |
| `caoJunta` | médio | o cão dá a volta ao rebanho e deita-se |
| `ovelhaPasta`, `burroOrelhas`, `josePeso`, `caoCauda`, `corujaPisca`, `corujaAsas` | micro | pequenos gestos contínuos (não contam nem bloqueiam) |

Para verificar: tecla **L** (ou `?agenda`) mostra o ciclo inteiro com todos os
eventos e os silêncios > 60 s a vermelho; tecla **E** força eventos.

## `aldeia.json`: a aldeia (fase 4)

Composição (tecla **K** mostra tudo por cima da cena): a aldeia fica nas
laterais, nos planos de fundo e do meio; a zona central fica livre.

| Onde | O quê |
|---|---|
| direita, fundo | colina da aldeia, casario (chaminés com fumo, janelas), forno |
| direita, meio | fonte, rio com reflexos, ponte de pedra, azenha |
| esquerda, fundo | colina do moinho, moinho de vento, castanheiro |
| esquerda, meio | oliveiras na encosta dos pastores |

- `ativo`: liga/desliga a aldeia toda; `transmontano`: granito, xisto e
  castanheiros mais marcados.
- `elementos`: flag e parâmetros de cada um (`moinho.velas`, `casario.casas`,
  `janelas.brilho`/`limiar`/`sequenciaSeg`, `fumo.opacidade`,
  `azenha.voltaSeg`, `forno`, `fonte`, `rio`, `ponte`, `arvores`).
- `vento`: `rajadaSeg`, `voltaVelasSeg`, `variacao` (moinho e árvores).
- `zonas`: retângulos de cada elemento (unidades da casota) e `plano`
  (`fundo`/`meio`: tamanho e perspetiva atmosférica).
- `percursos`: pontos de passagem de cada figura.
- `figuras`: `padeira`, `lavadeira`, `aguadeiro`, `moleiro`, `viajante`
  (percurso, plano, altura, modo `ida`/`idaVolta`/`fixo`), `galinhas`,
  `portas` (aldeões que saem à porta na anunciação e seguem os Reis).
  Frequência e duração de cada uma em `eventos.json` (zonas `aldeia`/`longe`).
- `luzDerrama`: luz da manjedoura que sai pelas aberturas da casota.

A aldeia reage à narrativa: na anunciação as janelas acendem-se uma a uma e
aparecem aldeões à porta a olhar para o céu; a caravana dos Reis chega pela
ponte (`scene.json` → `magos.longe`) e os aldeões seguem-na com o olhar.

Cores: bloco `aldeia` em cada tema (paredes, telhados, granito, xisto, pedra,
colinas, árvores, água, reflexos, janelas, fumo) e papéis de cor das figuras
(`saia_aldeia1/2`, `blusa_aldeia1/2`, `lenco_aldeia1/2`, `avental`, `calcas`,
`tunica_aldeia1/2/3`, `capa_viajante`, `barrete`, `trouxa`, `cantaro`,
`saco`, `pao`, `galinha`, `crista`).

## `cenas.json` e `poses.json`: mini-cenas (fase 5)

As personagens interagem em **mini-cenas**: sequências curtas (20–60 s) de
poses, objetos que passam de mão em mão e (nas entregas seguintes) olhares.
A agenda de eventos decide **quando** acontecem; estes ficheiros dizem **o
quê**. Cada cena entra na agenda como um evento `cena_<id>`, por isso respeita
a zona, o peso (só uma cena `medio` de cada vez), as janelas, o `requer`, as
pausas dos momentos-chave e a emenda do ciclo. Ver a vista do ciclo (`L`).

**`poses.json`**: por personagem (`maria`, `jose`), poses com nome. Cada pose
é um **desvio em relação ao repouso**, por parte: `rot` (radianos; positivo
roda no sentido dos ponteiros do relógio), `dx`/`dy` (unidades da figura),
`sy`/`sx` (escala; `sx: -1` espelha), `kx` (inclinação lateral com os pés no
chão: negativo = inclina para a direita do ecrã). `_corpo` = a figura inteira.
As partes têm hierarquia (ombro → cotovelo → mão: o antebraço acompanha o
braço). As poses somam-se às micro-animações (respiração…), por isso a
figura nunca fica parada. Os ângulos que fazem a mão chegar ao Menino foram
calculados para a casota por omissão: se a tua calibração mudar muito as
proporções, afina `kx`/`dx` e os ângulos do braço em `estender`.

**`cenas.json`**:

| Campo | O que é |
|---|---|
| `objetos` | objetos transportáveis e o seu titular em repouso (`menino`: `manjedoura`) |
| `cenas.<id>.ativo` | liga/desliga a cena |
| `nome`, `zona`, `peso` | como em `eventos.json` (dois eventos da mesma zona não se sobrepõem; `medio` = só um de cada vez) |
| `mediaSeg`, `intervaloMinSeg` | frequência média e intervalo mínimo |
| `maxPorCiclo` | máximo por ciclo (0 = sem limite); usar 1–2 nos momentos de humor |
| `janelas`, `requer` | minutos do ciclo em que pode acontecer; condição (como em `eventos.json`) |
| `passos` | lista de passos (ver abaixo); a duração da cena é a soma |

Cada **passo**: `dur` (s); `poses` = `{ personagem: pose }` (só as que mudam;
as outras mantêm a anterior); `transSeg` (tempo a chegar à pose; o resto do
passo mantém-na); `objetos` = `{ menino: { titular, ancora, rot } }` (o
titular é `manjedoura`, `maria` ou `jose`; a âncora é um ponto da figura:
`colo`, `maoD`, `maoE`, `cabeca`; `rot` inclina o objeto); `entregaSeg`
(tempo que o objeto demora a passar para o novo titular: a posição interpola
entre as duas âncoras, sem saltos); `osc` = lista de oscilações
`{ ator, parte, campo, amp, periodoSeg, fase }` (ex.: embalar), com entrada e
saída suaves. A cena começa e acaba em `repouso`.

Mini-cenas atuais (Sagrada Família e animais), com a frequência média:

| Cena | Duração | Frequência | O que acontece |
|---|---|---|---|
| `mariaEmbala` | ~30 s | ~5 min | Maria pega no Menino, embala-o e deita-o |
| `passaJose` | ~36 s | ~18 min (máx. 3/ciclo) | Maria passa o Menino a José, que o embala e devolve |
| `joseVigia` | ~19 s | ~12 min | José olha para a porta, a estrela e Maria |
| `meninoEstende` | ~10 s | ~15 min (máx. 2) | O Menino estende os bracinhos; a manjedoura brilha um pouco mais |
| `bafoAnimais` | ~17 s | ~13 min | Boi e burro sopram bafo quente para o Menino (vapor) |
| `burroPalha` | ~12 s | ~25 min (máx. 1) | Humor: o burro quer a palha e José afasta-lhe o focinho |

Cenas dos pastores (`grupo: "pastores"`, só depois da fogueira, em 19–37 e
43–49 min, enquanto estão no lugar; zona `esquerda`, por isso não se sobrepõem
ao cão a juntar o rebanho):

| Cena | Duração | O que acontece |
|---|---|---|
| `pastoresApontam` | ~15 s | Um pastor aponta o cajado à casota e outro ergue a lanterna |
| `pastorTimido` | ~13 s | Convidado a aproximar-se, o mais novo olha o Menino, encolhe-se e desvia o olhar |
| `pastorOferece` | ~12 s (máx. 1) | O pastor do cordeiro inclina-se e ergue o cordeiro em oferta |
| `pastoresConversam` | ~14 s | Dois olham-se e acenam; o terceiro olha o fogo |

Os pastores só têm braço de um segmento: os gestos são o braço, a cabeça e a
inclinação do corpo (o antebraço fica para uma revisão do desenho).
Os pastores também olham (`atencao.json`, `pastor1-3`), por ordem das cenas.

Cenas dos Reis (`grupo: "reis"`, zona `direita`):

| Cena | Quando | O que acontece |
|---|---|---|
| `reisOlham` (~13 s) | durante a adoração (min 39,97–40,6) | Ajoelhados, olham o Menino e depois uns para os outros |
| `reiReverencia` (~12 s) | durante a adoração | O mais velho curva-se mais; outro leva a mão ao peito |
| `reisConversam` (~14 s) | depois, até à retirada (41,1–49,6) | Em pé junto aos camelos, dois acenam; o terceiro olha o camelo |
| `camelosEspreitam` (~14 s) | idem | Um camelo estica o pescoço para a casota, outro baixa a cabeça |

`ignoraPausa: true` deixa a cena acontecer durante um momento com
`pausaAmbiente` (as da adoração); `requer: "reisAteRetirada"` = Reis em cena.
Os Reis olham (`atencao.json`, `mago1-3`). Alvos novos: `mago1-3`, `camelo1-3`.

Anjos e aldeia (eventos da agenda, não mini-cenas):

- `anjoTelhado` (`eventos.json`, ~14–18 s, a cada ~12 min, máx. 3): um anjinho
  pousa na cumeeira (do lado sorteado), acena e esvanece; Maria, José e os
  animais olham (`atencao.json`). Posição, tamanho e luz em `scene.json` →
  `anjoTelhado` (`dx`/`dy` em relação ao ponto mais alto do telhado: afinar
  com a tua casota).
- `crianca` (`eventos.json`, ~11–14 s, a cada ~7 min): uma criança corre até à
  fonte e volta (passo rápido e saltitado). Percurso em `aldeia.json` →
  `percursos.crianca`, tamanho/modo em `figuras.crianca`.

Passos novos: `brilho` (0..1, realça a manjedoura) e `vapor` (`["boi","burro"]`,
atores com pose no passo). O bloco `vapor` de `cenas.json` afina o bafo
(`periodoSeg`, `vidaSeg`, `tamanho`, `alfa`) e a cor vem do tema (`vapor.cor`).
Os bracinhos do Menino (`menino.bracos_cima`) estão escondidos atrás dos panos
em repouso. Ficam para as entregas seguintes: lenha/água pela porta, ovelha
na casota, camelo à janela.
Teclas: `J` força a cena seguinte da lista (o overlay `D` mostra o passo).
Para testar uma cena sem esperar: `?minuto=20&cena=mariaEmbala&cenat=12`
(arranca no segundo 12 dela); com `&congelar` o relógio pára.

## `atencao.json`: para onde olham (fase 5.2)

Maria, José, o boi e o burro olham uns para os outros e para o que acontece.
Tudo é função pura do tempo do ciclo: no início de cada ciclo calcula-se (com
a semente e o número do ciclo) uma agenda de olhares por personagem, e a
cabeça passa de um alvo ao seguinte em `misturaSeg`.

- `ativo`: liga/desliga o sistema todo. Cada personagem tem também `ativo`.
- `personagens.<nome>`: `frente` (para onde olha na arte: 1 = direita, -1 =
  esquerda; o `espelhar` do `scene.json` é automático), `limiteFrenteGraus` e
  `limiteTrasGraus` (limites do pescoço), `podeOlharAtras` (a cabeça espelha-se
  para olhar para trás: José a olhar para a porta), `orelhas` (fração do
  ângulo que as orelhas acompanham: burro) e `repouso`.
- `repouso`: `alvos` = `[nome, peso]`, `cadaSeg` e `duracaoSeg` (intervalos
  mín–máx): de vez em quando olha para um alvo sorteado (Maria→Menino,
  José→Maria, os animais uns para os outros).
- `reacoes`: quando o `evento` da agenda acontece (estrela cadente, coruja a
  voar, o Menino a brilhar, o burro a zurrar), cada personagem em `quem` olha
  para o `alvo` com a `probabilidade` dada, depois de um atraso sorteado em
  `atrasoSeg` (assim nem todos reagem ao mesmo tempo) e até `extraSeg` depois.
- `momentos`: o mesmo, ligado a um momento da narrativa e a uma `fase` dele
  (anjo na anunciação, pastores a chegar, camelos dos Reis).
- `troncoSegue`: quanto o tronco acompanha o olhar (inclinação).

Alvos: `menino`, `maria`, `jose`, `boi`, `burro`, `porta` (1.ª abertura da
calibração), `estrela`, `cadente`, `coruja`, `anjo`, `pastor`, `camelo`. Uma
mini-cena manda no olhar enquanto dura (`cenas.json` → `olha` em cada passo).
Para ver quem olha para quê: tecla `A` (ou `?olhar`) e o overlay `D`.

## `themes/*.json`: temas

| Chave | Significado |
|---|---|
| `ceu` | `{"tipo": "solido", "cor": …}` ou `{"tipo": "degrade", "cores": [[0, topo], …, [1, horizonte]]}` |
| `chao.cor` | cor abaixo do horizonte |
| `estrelas` | `cor`, `brilho`, `cintilacao` (0–1), `desvanecerHorizonte` (0–1) |
| `estrelaBelem` | `cor`, `corHalo`, `brilho`, `raioHalo` |
| `figuras.cores` | cor de cada papel: `manto_maria`, `veste_jose`, `pele`, `madeira`, `palha`, `panos`, `aureola`… |
| `figuras.brilho` | multiplica todas as cores das figuras (0.8 = 20 % mais escuras) |
| `figuras.aureolas` | `true` / `false` |
| `figuras.contorno` | linha escura entre as partes (`largura` 0 = sem linha) |
| `luzManjedoura` | `cor`, `brilho` e `raio` do brilho do Menino |
| `anjo` | `corBrilho`, `brilho` e `raio` da luz à volta do anjo |
| `lanterna` | `cor`, `brilho` e `raio` da luz da lanterna do pastor |
| `estrelaCadente` | `cor`, `brilho`, `espessura` |

Papéis de cor das figuras novas: `pelo_camelo`, `pelo_camelo_longe` (patas
do lado de lá), `manta_camelo`, `carga_camelo`, `pelo_cao`, `pelo_cao_longe`,
`peito_cao`, `orelha_cao`, `tunica_pastor3`, `capa_pastor3`, `lenco_pastor3`,
`barba_pastor3`, `penas_coruja`, `peito_coruja`, `asas_coruja`,
`cara_coruja`, `olhos_coruja`, `bico`, `patas_coruja`. O bloco `aves` do tema
tem `cor`, `brilho` e `nevoa` (quanto os pássaros tendem para a cor da névoa).

Papéis de cor do marco 2: `pelo_boi`, `chifre`, `focinho`,
`pelo_burro`, `focinho_burro`, `crina`, `olho`, `la`, `cara_ovelha`,
`patas_ovelha`, `pernas`, `cinto`, `metal`, `luz_lanterna`,
`tunica_pastor1/2`, `capa_pastor1/2`, `lenco_pastor1/2`,
`veste_mago1/2/3`, `manto_mago1/2/3`, `pele_mago1/2/3`, `barba_mago1/3`,
`presente_mago1/2/3`, `ouro`, `veste_anjo`, `asas`, `asa_tras`,
`cabelo_anjo`.

Um papel que não esteja no tema usa a cor `padrao` (o tema crepúsculo usa-a
para pôr tudo em silhueta). Sem `padrao`, aparece a magenta, para se notar.

Temas incluídos: **noite** (fundo preto), **crepusculo** (degradê azul e
silhuetas), **madrugada** (degradê azul-noite com figuras de cor suave) e
**contraste** (cores mais claras e contorno grosso, para projetores fracos).

Para criar um tema novo, copiar um dos ficheiros, mudar as cores e
acrescentar o nome à lista `temas` em `settings.json`.

## `calibration.json`: calibração

É gerado pela tecla S no modo de calibração, mas também pode ser editado à mão:

- `cantos`: os 4 cantos da imagem no ecrã (frações da janela), pela ordem
  sup. esq., sup. dir., inf. dir., inf. esq.
- `casota`: retângulo `x, y, w, h` em frações da imagem.
- `mascara`: contorno real da casota (polígono, unidades da casota). Esconde
  o que passa por trás (viajante, coruja a voar) e o ponto mais alto é onde
  acaba o feixe da estrela.
- `aberturas`: porta/janelas (polígonos), por onde sai a luz da manjedoura.
  Ambos se editam no modo de calibração com a tecla M.
