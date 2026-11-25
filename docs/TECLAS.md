# Teclas

## Uso normal / pré-visualização

| Tecla | Ação |
|---|---|
| `F` | alterna entre o modo acelerado (×`velocidadeRapida`, por omissão ×6: o ciclo de 15 min em 2,5 min) e a velocidade normal |
| `G` | saltar para um minuto: escrever `22` ou `22:30` e carregar em Enter (Esc cancela) |
| `1`…`5` | saltar para o início da fase 1…5 da linha do tempo |
| `0` | saltar para o minuto 0 |
| `→` / `←` | avançar / recuar 1 minuto (com Shift: 5 minutos) |
| `T` | passar já ao tema seguinte (noite → crepúsculo → madrugada → contraste); a rotação automática continua a partir dele |
| `E` | forçar um evento agora, para testar (cada toque passa ao seguinte: estrela cadente, ovelha a pastar, orelhas do burro, cabeça do boi, Maria inclina, José muda o peso, burro baixa a cabeça, cão corre, cão abana a cauda, coruja pisca, coruja vira a cabeça, coruja sacode as asas, bando de pássaros) |
| `V` | ligar/desligar **todos** os efeitos de "vida" (fase 1), para comparar antes/depois na parede |
| `B` | medir o desempenho durante 10 s (FPS e tempo de desenho por frame); o resultado aparece numa mensagem e no debug |
| `D` | mostrar ou esconder o overlay de debug (minuto, fase, FPS, tema, valores das pistas) |
| `C` | entrar ou sair do modo de calibração |

## Modo de calibração (`C`)

| Tecla / rato | Ação |
|---|---|
| arrastar um **círculo numerado** | move esse canto da imagem projetada (corrige a perspetiva) |
| arrastar o **interior do retângulo amarelo** | move a casota |
| arrastar um **quadrado amarelo** | redimensiona a casota por esse canto |
| `Tab` / `Shift+Tab` | selecionar o elemento seguinte / anterior (fica a vermelho) |
| setas | afinar o elemento selecionado 1 px (com Shift: 10 px) |
| `S` | **gravar** em `config/calibration.json` |
| `R` | repor a última calibração gravada |
| `Shift+R` | repor a calibração de fábrica (ecrã inteiro, casota ao centro) |
| `H` | esconder ou mostrar o painel de ajuda |
| `C` ou `Esc` | sair (avisa se houver alterações por gravar) |

### Procedimento sugerido na parede
1. `C` para entrar. Arrastar os 4 círculos até a moldura branca coincidir
   com a zona útil da parede e as linhas da grelha ficarem direitas.
2. Arrastar e redimensionar o retângulo amarelo até coincidir com a casota
   real. Afinar com Tab e as setas.
3. `S` para gravar. Deve aparecer "Calibração gravada…".
4. Se não for possível gravar (por exemplo, com o overlay do sistema de
   ficheiros ativo), o browser descarrega um `calibration.json`. Copiar
   esse ficheiro para `config/`.
