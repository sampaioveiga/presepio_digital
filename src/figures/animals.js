// Animais: boi e burro (deitados, junto à manjedoura) e ovelha (de pé, anda
// com os pastores). Desenhos originais em silhueta, virados para a DIREITA
// (usar "espelhar" no scene.json para os virar para a esquerda).
// Origem (0, 0) no chão, ao centro; y negativo para cima.

import { circle, ellipse } from './figure.js';

// Boi deitado, cabeça levantada.
export const BOI = {
  name: 'boi',
  height: 64,
  parts: [
    {
      id: 'cauda',
      role: 'pelo_boi',
      pivot: [-44, -24],
      d: 'M -44 -26 C -52 -22 -54 -12 -52 -4 L -55 0 L -47 0 L -49 -4 C -50 -12 -48 -18 -42 -21 Z',
    },
    { id: 'corpo', role: 'pelo_boi', d: ellipse(-8, -18, 40, 18) },
    { id: 'patas', role: 'pelo_boi', d: 'M 6 0 C 10 -7 22 -8 32 -2 L 32 0 Z' },
    {
      id: 'cabeca',
      role: 'pelo_boi',
      pivot: [20, -30],
      d: 'M 14 -38 C 24 -48 38 -50 46 -43 L 56 -31 C 59 -26 56 -20 50 -20 L 40 -22 C 30 -22 20 -24 12 -26 Z',
    },
    {
      id: 'chifres',
      group: 'cabeca',
      role: 'chifre',
      pivot: [20, -30],
      d: 'M 32 -46 C 26 -54 28 -62 35 -61 C 32 -57 33 -52 37 -47 Z M 40 -47 C 41 -55 46 -59 50 -56 C 46 -54 44 -51 44 -46 Z',
    },
    {
      id: 'orelha',
      group: 'cabeca',
      role: 'pelo_boi',
      pivot: [20, -30],
      d: 'M 30 -42 C 22 -46 16 -43 17 -39 C 21 -38 26 -39 31 -39 Z',
    },
    { id: 'focinho', group: 'cabeca', role: 'focinho', pivot: [20, -30], d: ellipse(53, -25, 6.5, 5.5) },
    { id: 'olho', group: 'cabeca', role: 'olho', pivot: [20, -30], d: circle(42, -38, 2) },
  ],
  anchors: { cabeca: { x: 40, y: -33, key: 'cabeca' }, focinho: { x: 53, y: -25, key: 'cabeca' } },
};

// Burro deitado, orelhas compridas.
export const BURRO = {
  name: 'burro',
  height: 76,
  parts: [
    {
      id: 'cauda',
      role: 'pelo_burro',
      pivot: [-38, -22],
      d: 'M -38 -24 C -45 -20 -47 -12 -46 -6 L -49 -1 L -42 -2 L -43 -6 C -43 -12 -41 -17 -36 -20 Z',
    },
    { id: 'corpo', role: 'pelo_burro', d: ellipse(-6, -16, 34, 16) },
    { id: 'patas', role: 'pelo_burro', d: 'M 6 0 C 10 -7 20 -8 28 -2 L 28 0 Z' },
    {
      id: 'pescoco',
      group: 'cabeca',
      role: 'pelo_burro',
      pivot: [18, -26],
      d: 'M 10 -24 C 12 -36 18 -46 26 -52 L 34 -45 C 29 -38 26 -30 26 -20 Z',
    },
    {
      id: 'crina',
      group: 'cabeca',
      role: 'crina',
      pivot: [18, -26],
      d: 'M 11 -28 C 13 -40 19 -48 26 -53 L 25 -48 C 20 -44 16 -37 15 -28 Z',
    },
    {
      id: 'orelhas',
      parent: 'cabeca',
      role: 'pelo_burro',
      pivot: [29, -52],
      d: 'M 25 -50 C 20 -60 19 -70 22 -75 C 27 -70 29 -60 30 -52 Z M 30 -51 C 30 -62 33 -70 37 -73 C 39 -66 36 -58 34 -50 Z',
    },
    {
      id: 'cabeca',
      role: 'pelo_burro',
      pivot: [18, -26],
      d: 'M 25 -53 C 32 -57 38 -51 44 -41 C 48 -35 48 -29 42 -27 C 36 -26 30 -34 25 -44 Z',
    },
    { id: 'focinho', group: 'cabeca', role: 'focinho_burro', pivot: [18, -26], d: ellipse(43.5, -31, 5.5, 4.5) },
    { id: 'olho', group: 'cabeca', role: 'olho', pivot: [18, -26], d: circle(35, -45, 1.8) },
  ],
  anchors: { cabeca: { x: 36, y: -42, key: 'cabeca' }, focinho: { x: 43.5, y: -31, key: 'cabeca' } },
};

// Ovelha de pé. Patas separadas para andar.
export const OVELHA = {
  name: 'ovelha',
  height: 36,
  parts: [
    { id: 'pata1', role: 'patas_ovelha', pivot: [-13, -12], d: 'M -15 -13 L -11 -13 L -11 0 L -15 0 Z' },
    { id: 'pata3', role: 'patas_ovelha', pivot: [10, -12], d: 'M 8 -13 L 12 -13 L 12 0 L 8 0 Z' },
    {
      id: 'la',
      role: 'la',
      d: 'M -22 -18 C -26 -26 -18 -32 -12 -29 C -9 -35 0 -35 3 -30 C 8 -35 16 -32 16 -26 C 22 -24 22 -14 16 -12 C 13 -7 5 -8 2 -10 C -2 -6 -10 -7 -12 -10 C -18 -8 -24 -12 -22 -18 Z',
    },
    { id: 'pata2', role: 'patas_ovelha', pivot: [-7, -12], d: 'M -9 -11 L -5 -11 L -5 0 L -9 0 Z' },
    { id: 'pata4', role: 'patas_ovelha', pivot: [16, -12], d: 'M 14 -11 L 18 -11 L 18 0 L 14 0 Z' },
    {
      id: 'cabeca',
      role: 'cara_ovelha',
      pivot: [15, -24],
      d: 'M 13 -28 C 17 -34 25 -34 28 -28 C 30 -24 29 -19 25 -18 C 21 -18 16 -22 13 -24 Z M 17 -29 C 13 -32 9 -31 9 -28 C 11 -27 14 -27 17 -27 Z',
    },
    { id: 'topete', group: 'cabeca', role: 'la', pivot: [15, -24], d: circle(19, -31, 4) },
  ],
};

// Perna fina e comprida com pé (camelo). x0 = centro da perna.
const pernaCamelo = (x0) => `M ${x0 - 3} -62 L ${x0 + 3} -62 L ${x0 + 2.5} -4 L ${x0 + 5} -2 L ${x0 + 5} 0 L ${x0 - 3} 0 Z`;

// Camelo de pé, com manta e alforges. Anda em "passo travado" (as duas
// patas do mesmo lado juntas), mais pesado e lento do que as pessoas.
export const CAMELO = {
  name: 'camelo',
  height: 108,
  parts: [
    { id: 'pata_t2', role: 'pelo_camelo_longe', pivot: [-22, -60], d: pernaCamelo(-22) },
    { id: 'pata_f2', role: 'pelo_camelo_longe', pivot: [26, -60], d: pernaCamelo(26) },
    {
      id: 'cauda',
      role: 'pelo_camelo',
      pivot: [-43, -66],
      d: 'M -43 -67 C -50 -62 -52 -52 -50 -44 L -47 -45 C -48 -52 -46 -60 -41 -63 Z',
    },
    {
      id: 'corpo',
      role: 'pelo_camelo',
      d: 'M -44 -62 C -46 -76 -36 -84 -22 -82 C -16 -100 4 -100 8 -84 C 18 -84 30 -80 32 -70 C 34 -60 26 -54 14 -54 L -30 -54 C -40 -54 -44 -58 -44 -62 Z',
    },
    {
      id: 'pescoco',
      role: 'pelo_camelo',
      pivot: [26, -70],
      d: 'M 22 -78 C 32 -79 39 -85 43 -97 L 52 -100 C 52 -88 46 -74 32 -60 Z',
    },
    {
      id: 'cabeca',
      group: 'pescoco',
      role: 'pelo_camelo',
      d: 'M 43 -99 C 47 -106 58 -106 64 -100 C 70 -96 70 -90 64 -89 L 54 -90 C 50 -92 46 -95 43 -99 Z M 46 -102 L 44 -108 L 50 -104 Z',
    },
    { id: 'olho', group: 'pescoco', role: 'olho', d: circle(54, -99, 1.7) },
    { id: 'pata_t1', role: 'pelo_camelo', pivot: [-30, -60], d: pernaCamelo(-30) },
    { id: 'pata_f1', role: 'pelo_camelo', pivot: [18, -60], d: pernaCamelo(18) },
    {
      id: 'manta',
      role: 'manta_camelo',
      pivot: [-10, -90],
      d: 'M -27 -84 C -19 -101 3 -101 7 -84 L 11 -70 L -31 -70 Z',
    },
    {
      id: 'carga',
      role: 'carga_camelo',
      pivot: [-10, -90],
      d: 'M -31 -73 L -18 -73 L -18 -58 C -18 -54 -31 -54 -31 -58 Z M -4 -73 L 9 -73 L 9 -58 C 9 -54 -4 -54 -4 -58 Z',
    },
    { id: 'franja', group: 'carga', role: 'ouro', d: 'M -31 -71 L 11 -71 L 11 -69 L -31 -69 Z' },
    // Lanterna pendurada à frente da sela: balança com a carga.
    { id: 'lanterna_pega', group: 'carga', role: 'metal', d: 'M 13 -70 L 15 -70 L 15 -62 L 13 -62 Z' },
    {
      id: 'lanterna',
      group: 'carga',
      role: 'metal',
      d: 'M 8 -62 L 20 -62 L 18 -59 L 19 -59 L 19 -49 L 20 -49 L 20 -47 L 8 -47 L 8 -49 L 9 -49 L 9 -59 L 10 -59 Z',
    },
    { id: 'lanterna_vidro', group: 'carga', role: 'luz_lanterna', d: 'M 10.5 -57.5 L 17.5 -57.5 L 17.5 -50.5 L 10.5 -50.5 Z' },
  ],
  luz: [14, -54],
  luzGrupo: 'carga',
  luzPivo: [-10, -90],
  sela: [-9, -86],
};

// Cão do pastor.
const pernaCao = (x0) => `M ${x0 - 1.8} -15 L ${x0 + 1.8} -15 L ${x0 + 1.6} -1.5 L ${x0 + 3.5} -1 L ${x0 + 3.5} 0 L ${x0 - 1.8} 0 Z`;
export const CAO = {
  name: 'cao',
  height: 40,
  parts: [
    { id: 'pata2', role: 'pelo_cao_longe', pivot: [-10, -15], d: pernaCao(-10) },
    { id: 'pata4', role: 'pelo_cao_longe', pivot: [14, -15], d: pernaCao(14) },
    {
      id: 'cauda',
      role: 'pelo_cao',
      pivot: [-19, -23],
      d: 'M -19 -25 C -26 -28 -30 -34 -30 -39 C -26 -37 -23 -31 -17 -21 Z',
    },
    {
      id: 'corpo',
      role: 'pelo_cao',
      d: 'M -21 -20 C -21 -27 -12 -29 -2 -28 C 8 -28 16 -28 18 -22 C 19 -16 14 -13 6 -13 L -14 -13 C -19 -13 -22 -16 -21 -20 Z',
    },
    { id: 'peito', role: 'peito_cao', d: 'M 10 -26 C 16 -27 19 -22 17 -16 C 15 -14 12 -14 10 -16 Z' },
    { id: 'pata1', role: 'pelo_cao', pivot: [-14, -15], d: pernaCao(-14) },
    { id: 'pata3', role: 'pelo_cao', pivot: [10, -15], d: pernaCao(10) },
    {
      id: 'cabeca',
      role: 'pelo_cao',
      pivot: [15, -25],
      d: 'M 11 -26 C 12 -32 18 -36 24 -35 C 28 -34 30 -31 34 -30 C 35 -27 33 -25 29 -25 L 22 -24 C 18 -22 14 -22 11 -24 Z',
    },
    { id: 'orelha', group: 'cabeca', role: 'orelha_cao', d: 'M 18 -34 C 16 -39 18 -42 22 -40 C 23 -37 22 -35 21 -32 Z' },
    { id: 'focinho', group: 'cabeca', role: 'olho', d: circle(34, -29.5, 1.6) },
    { id: 'olho', group: 'cabeca', role: 'olho', d: circle(25, -31, 1.3) },
  ],
};

// Coruja pousada, de frente. Pisca os olhos, vira a cabeça, sacode as asas.
export const CORUJA = {
  name: 'coruja',
  height: 38,
  parts: [
    { id: 'patas', role: 'patas_coruja', d: 'M -6 0 L -4 -3 L -2 0 Z M 2 0 L 4 -3 L 6 0 Z' },
    {
      id: 'corpo',
      role: 'penas_coruja',
      d: 'M -9 -1 C -12 -6 -12 -18 -8 -22 C -4 -26 4 -26 8 -22 C 12 -18 12 -6 9 -1 Z',
    },
    { id: 'peito', role: 'peito_coruja', d: ellipse(0, -10, 5.5, 7.5) },
    { id: 'asa_esq', role: 'asas_coruja', pivot: [-9, -20], d: 'M -9 -21 C -14 -14 -13 -5 -8 -1 L -6 -14 Z' },
    { id: 'asa_dir', role: 'asas_coruja', pivot: [9, -20], d: 'M 9 -21 C 14 -14 13 -5 8 -1 L 6 -14 Z' },
    {
      id: 'cabeca',
      role: 'penas_coruja',
      pivot: [0, -22],
      d: 'M -9 -22 C -11 -30 -6 -35 0 -35 C 6 -35 11 -30 9 -22 C 6 -20 -6 -20 -9 -22 Z M -8 -31 L -10 -38 L -4 -33 Z M 8 -31 L 10 -38 L 4 -33 Z',
    },
    { id: 'cara', group: 'cabeca', role: 'cara_coruja', d: `${ellipse(-3.3, -27.5, 3.8, 4)} ${ellipse(3.3, -27.5, 3.8, 4)}` },
    { id: 'olhos', parent: 'cabeca', role: 'olhos_coruja', pivot: [0, -27.5], d: `${circle(-3.3, -27.5, 2.1)} ${circle(3.3, -27.5, 2.1)}` },
    { id: 'bico', group: 'cabeca', role: 'bico', d: 'M -1.2 -25.5 L 1.2 -25.5 L 0 -22.5 Z' },
  ],
};
