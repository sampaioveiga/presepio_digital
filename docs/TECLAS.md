# Teclas

## Uso normal / pré-visualização

| Tecla | Ação |
|---|---|
| `F` | alterna entre o modo acelerado (×`velocidadeRapida`, por omissão ×6: o ciclo de 60 min em 10 min) e a velocidade normal |
| `G` | saltar para um minuto: escrever `22` ou `22:30` e carregar em Enter (Esc cancela) |
| `1`…`6` | saltar para o início de cada momento da narrativa (1 colinas, 2 anunciação, 3 caminhada, 4 fogueira, 5 Reis, 6 retirada) |
| `0` | saltar para o minuto 0 |
| `→` / `←` | avançar / recuar 1 minuto (com Shift: 5 minutos) |
| `T` | passar já ao tema seguinte (noite → crepúsculo → madrugada → contraste); a rotação automática continua a partir dele |
| `E` | forçar já o evento aleatório seguinte da lista (cada toque passa ao próximo tipo; o nome aparece numa mensagem) |
| `A` | mostrar/esconder as linhas de olhar (da cabeça de cada personagem ao alvo); o overlay `D` diz quem olha para quê |
| `J` | forçar já a mini-cena seguinte da lista (cada toque passa à próxima; o nome aparece numa mensagem; o passo atual vê-se no overlay `D`) |
| `K` | mostrar/esconder a vista de composição (zonas da aldeia, percursos, máscara da casota) |
| `L` | mostrar/esconder a vista do ciclo inteiro: momentos e eventos agendados, silêncios > 60 s a vermelho |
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
| `M` | mudar o que se edita: casota → **máscara** (contorno real da casota) → **aberturas** (porta/janelas por onde sai a luz) |
| `A` | (máscara/aberturas) acrescentar um ponto a seguir ao selecionado |
| `Delete` | (máscara/aberturas) apagar o ponto selecionado (uma abertura com menos de 3 pontos desaparece) |
| `N` | (aberturas) criar uma abertura nova |
| `H` | esconder ou mostrar o painel de ajuda |
| `C` ou `Esc` | sair (avisa se houver alterações por gravar) |

### Procedimento sugerido na parede
1. `C` para entrar. Arrastar os 4 círculos até a moldura branca coincidir
   com a zona útil da parede e as linhas da grelha ficarem direitas.
2. Arrastar e redimensionar o retângulo amarelo até coincidir com a casota
   real. Afinar com Tab e as setas.
3. `M` para editar a **máscara**: arrastar os pontos ciano até seguirem o
   contorno real da casota (telhado incluído). O ponto mais alto é onde
   termina o feixe da estrela; o que passa por trás fica escondido.
4. `M` outra vez para as **aberturas**: arrastar os pontos laranja para a
   porta/janelas reais (N cria outra). Por aí sai a luz da manjedoura.
5. `S` para gravar. Deve aparecer "Calibração gravada…".
4. Se não for possível gravar (por exemplo, com o overlay do sistema de
   ficheiros ativo), o browser descarrega um `calibration.json`. Copiar
   esse ficheiro para `config/`.
