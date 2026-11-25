// Sagrada Família: Maria, José e o Menino na manjedoura.
// Desenhos originais em silhueta: formas cheias e simples, sem detalhe fino,
// pensadas para um projetor de baixa resolução.
// A ordem das partes é a ordem de desenho (de trás para a frente).

import { circle, ellipse, ring } from './figure.js';

// Maria ajoelhada, virada para a direita (para a manjedoura).
export const MARIA = {
  name: 'maria',
  height: 70,
  parts: [
    { id: 'aureola', group: 'cabeca', role: 'aureola', halo: true, evenodd: true, d: ring(9, -57, 15, 3) },
    {
      id: 'manto',
      role: 'manto_maria',
      pivot: [0, -30],
      d: 'M -30 0 C -31 -22 -24 -46 -10 -60 C -2 -68 12 -70 18 -61 C 22 -53 19 -43 21 -33 C 24 -21 29 -8 31 0 Z',
    },
    {
      id: 'veste',
      role: 'veste_maria',
      d: 'M 6 -44 C 12 -46 18 -44 20 -36 C 23 -24 27 -10 29 0 L 10 0 C 10 -14 6 -30 6 -44 Z',
    },
    { id: 'cabeca', role: 'pele', pivot: [8, -48], d: circle(10, -55, 7.5) },
    {
      id: 'maos',
      role: 'pele',
      pivot: [18, -38],
      d: 'M 16 -38 C 21 -42 26 -47 30 -47 C 31 -43 28 -37 20 -33 Z',
    },
  ],
};

// José de pé com cajado, virado para a esquerda (para a manjedoura).
export const JOSE = {
  name: 'jose',
  height: 104,
  parts: [
    { id: 'aureola', group: 'cabeca', role: 'aureola', halo: true, evenodd: true, d: ring(1, -88, 16, 3) },
    {
      id: 'cajado',
      role: 'madeira',
      pivot: [-25, -56],
      d: 'M -28 0 L -28 -100 C -28 -113 -12 -114 -12 -103 L -12 -98 L -17 -98 L -17 -102 C -17 -108 -23 -108 -23 -100 L -23 0 Z',
    },
    {
      id: 'veste',
      role: 'veste_jose',
      d: 'M -17 0 C -20 -28 -19 -56 -13 -72 C -9 -80 9 -80 13 -72 C 19 -56 21 -28 23 0 Z',
    },
    {
      id: 'manto',
      role: 'manto_jose',
      d: 'M 2 -76 C 12 -78 16 -70 18 -58 C 20 -40 22 -20 23 0 L 10 0 C 10 -24 8 -50 2 -76 Z',
    },
    { id: 'cabeca', role: 'pele', pivot: [0, -78], d: circle(0, -86, 9) },
    {
      id: 'cabelo',
      group: 'cabeca',
      role: 'cabelo',
      pivot: [0, -78],
      d: 'M -8 -90 C -6 -99 8 -99 10 -89 C 11 -82 10 -77 7 -74 C 6 -81 4 -88 -8 -90 Z M -9 -83 C -10 -74 -2 -70 5 -76 C 2 -79 -2 -81 -4 -84 Z',
    },
    {
      id: 'braco',
      role: 'veste_jose',
      pivot: [-4, -64],
      d: 'M -4 -68 C -12 -65 -19 -61 -24 -59 L -22 -52 C -16 -54 -9 -57 -2 -59 Z',
    },
    { id: 'mao', role: 'pele', pivot: [-4, -64], d: circle(-25, -56, 4) },
  ],
};

// Manjedoura com o Menino.
export const MANJEDOURA = {
  name: 'manjedoura',
  height: 46,
  parts: [
    {
      id: 'pernas',
      role: 'madeira',
      d: 'M -27 0 L -19 0 L 22 -24 L 14 -24 Z M 27 0 L 19 0 L -22 -24 L -14 -24 Z',
    },
    { id: 'cocho', role: 'madeira', d: 'M -31 -31 L 31 -31 L 24 -18 L -24 -18 Z' },
    {
      id: 'palha',
      role: 'palha',
      d: 'M -32 -30 Q -25 -40 -17 -33 Q -9 -42 0 -33 Q 9 -42 17 -33 Q 25 -40 32 -30 Z',
    },
    { id: 'aureola', group: 'cabeca', role: 'aureola', halo: true, evenodd: true, d: ring(-14, -38, 10.5, 2.5) },
    { id: 'panos', role: 'panos', d: ellipse(3, -36, 15, 6.5) },
    { id: 'cabeca', role: 'pele', pivot: [-14, -38], d: circle(-14, -38, 5.5) },
  ],
};

// Posição do Menino dentro da figura da manjedoura (para o brilho).
export const MENINO_CENTRO = [-4, -37];
