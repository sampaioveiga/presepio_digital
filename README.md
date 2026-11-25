# Presépio Digital Projetado

Animação cíclica de 60 minutos, num browser, projetada numa parede e
alinhada com uma casota física. Tudo local e offline: sem CDNs, sem
bibliotecas externas, sem passo de build.

## Arrancar (no PC ou no Pi)

```sh
python3 server/serve.py
```

Depois abrir **http://127.0.0.1:8765/** no Chromium (F11 para ecrã inteiro).

O servidor é necessário porque o Chromium não lê ficheiros JSON a partir de
`file://`, e é ele que grava a calibração em `config/calibration.json`. Só
escuta em `127.0.0.1` e não faz pedidos para fora.

### Parâmetros úteis no URL

| Parâmetro | Efeito |
|---|---|
| `?minuto=22` | começa no minuto 22 |
| `?tema=crepusculo` | força um tema |
| `?debug` | mostra o overlay de debug |
| `?calibrar` | arranca no modo de calibração |

Podem combinar-se: `?minuto=40&tema=crepusculo&debug`.

## Documentação

- [docs/TECLAS.md](docs/TECLAS.md): todas as teclas
- [docs/CONFIG.md](docs/CONFIG.md): o que se pode afinar em cada ficheiro de `config/`

## Estrutura

```
index.html, css/          página e estilos
config/                   tudo o que se afina (JSON)
src/core/                 relógio, linha do tempo, eventos, layout, matemática
src/render/               camadas: céu, estrela cadente, Estrela de Belém, anjo,
                          procissões (pastores, Magos), casota (família e animais)
src/figures/              figuras em path SVG, por partes (família, animais, visitantes)
src/ui/                   calibração (homografia), debug, mensagens
server/serve.py           servidor local (só biblioteca standard do Python)
deploy/                   (marco 3) scripts para o Raspberry Pi
```

## Princípios

- **A cena é uma função do tempo.** `t = tempo decorrido mod 3600 s`. Tudo
  o que se vê é calculado a partir de `t`, sem estado acumulado. Por isso
  a emenda 60→0 não salta, e saltar ou acelerar é trivial.
- **As oscilações usam períodos que dividem a hora** (cintilar, pulsação,
  brilho), para fecharem o ciclo na mesma fase.
- **Não há alocações por frame nem alterações ao DOM durante a animação**,
  para poder correr dias seguidos sem degradar.
