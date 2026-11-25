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
| `tema` | tema ao arrancar (`noite` ou `crepusculo`) |
| `temas` | temas disponíveis para a tecla T (um ficheiro por tema em `config/themes/`) |
| `brilhoGlobal` | 0–1, escurece tudo por igual |
| `fpsMaximo` | limite de FPS (30 poupa o Pi; 0 = sem limite) |
| `minutoInicial` | onde começa o ciclo ao arrancar |
| `velocidadeRapida` | multiplicador da tecla F (24 = 1 h em 2,5 min) |
| `semente` | muda a disposição das estrelas (e, mais tarde, dos eventos aleatórios) |
| `debugAoArrancar` | mostra o overlay de debug logo ao arrancar |

## `timeline.json`: linha do tempo

- `fases`: nomes e minutos de início, usados pelo debug e pelas teclas 1–5.
- `pistas`: cada pista é uma lista de pontos `[minuto, valor]`. Entre pontos
  o valor muda suavemente. Um terceiro elemento `"linear"` (`[10, 1, "linear"]`)
  torna a transição seguinte linear em vez de suave.
- **O ciclo é circular:** depois do último ponto, o valor volta suavemente ao
  do primeiro ponto até ao minuto 60. Por isso a emenda nunca salta, e não é
  preciso repetir o ponto do minuto 0 no minuto 60.

| Pista | O que controla |
|---|---|
| `estrelas` | fração de estrelas visíveis (as estrelas aparecem uma a uma) |
| `estrelaBelem` | intensidade da Estrela de Belém |
| `luzManjedoura` | brilho à volta do Menino |
| `anjo`, `pastores`, `magos` | presença e progresso das visitas (marco 2) |

## `scene.json`: posições

Todas as posições são **relativas à casota** marcada na calibração. Se a
casota mudar de sítio ou de tamanho, tudo a acompanha.

- `x`: 0 = lado esquerdo da casota, 1 = lado direito. 0.5 = centro, −1 =
  uma largura de casota à esquerda.
- `y`: 0 = topo da casota, 1 = base. Valores negativos ficam acima.
- `altura`: altura da figura em frações da altura da casota.
- `espelhar`: vira a figura horizontalmente.

Outras chaves: `horizonte` (linha do chão), `estrelas` (quantidade, tamanhos,
velocidade de cintilação, margem livre à volta da casota) e `estrelaBelem`
(posição e tamanho).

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

Para criar um tema novo, copiar um dos ficheiros, mudar as cores e
acrescentar o nome à lista `temas` em `settings.json`.

## `calibration.json`: calibração

É gerado pela tecla S no modo de calibração, mas também pode ser editado à mão:

- `cantos`: os 4 cantos da imagem no ecrã (frações da janela), pela ordem
  sup. esq., sup. dir., inf. dir., inf. esq.
- `casota`: retângulo `x, y, w, h` em frações da imagem.
