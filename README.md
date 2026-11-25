# Presépio Digital Projetado

Animação cíclica de 15 minutos (configurável em `config/timeline.json`), num browser, projetada numa parede e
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
| `?tema=crepusculo` | tema do primeiro ciclo (depois os temas rodam a cada ciclo) |
| `?debug` | mostra o overlay de debug |
| `?calibrar` | arranca no modo de calibração |
| `?semvida` | arranca com os efeitos de vida desligados (como a tecla V) |
| `?sem=luzNasFiguras,parallax` | desliga só esses efeitos de `vida.json` |
| `?semceu=nuvens,lua` | desliga só esses elementos do céu (`ceu.json`); `?semceu=tudo` desliga o céu novo todo |
| `?composicao` | abre a vista de composição (como a tecla K) |
| `?semaldeia` | arranca sem a aldeia (para comparar/medir) |
| `?agenda` | abre a vista do ciclo (como a tecla L) |
| `?medir` | mede o desempenho 10 s depois de arrancar (útil no Pi, sem teclado) |

Podem combinar-se: `?minuto=40&tema=crepusculo&debug`.

## Documentação

- [docs/TECLAS.md](docs/TECLAS.md): todas as teclas
- [docs/CONFIG.md](docs/CONFIG.md): o que se pode afinar em cada ficheiro de `config/`
  (incluindo `vida.json`, movimento/profundidade/luz, e `ceu.json`, o céu)

## Estrutura

```
index.html, css/          página e estilos
config/                   tudo o que se afina (JSON)
src/core/                 relógio, linha do tempo, narrativa, agenda de eventos,
                          layout, ruído, matemática
src/render/               camadas: céu (estrelas, lua, nuvens, estrelas cadentes),
                          Estrela de Belém (cauda, feixe), anjo,
                          procissões (pastores, cão, Magos, camelos), casota
                          (família e animais), aves noturnas (coruja, bando),
                          colinas, realizadores dos pastores (fogueira) e dos
                          Reis (presentes), pirilampos, aldeia (paisagem e figuras)
src/figures/              figuras em path SVG, por partes (família, animais, visitantes)
src/ui/                   calibração (homografia), debug, mensagens
server/serve.py           servidor local (só biblioteca standard do Python)
```

## Princípios

- **A cena é uma função do tempo.** `t = tempo decorrido mod duração do ciclo`. Tudo
  o que se vê é calculado a partir de `t`, sem estado acumulado. Por isso
  a emenda fim→início não salta, e saltar ou acelerar é trivial.
- **As oscilações e o ruído suave são periódicos no ciclo**: dentro do ciclo
  nada se repete, e no fim o ciclo volta exatamente ao início (emenda
  invisível; o mesmo minuto mostra sempre o mesmo, com a mesma semente).
- **Não há alocações por frame nem alterações ao DOM durante a animação**,
  para poder correr dias seguidos sem degradar.
