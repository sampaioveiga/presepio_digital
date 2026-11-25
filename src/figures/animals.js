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
