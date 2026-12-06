// Sagrada Família: Maria, José e o Menino na manjedoura.
// Desenhos originais em silhueta: formas cheias e simples, sem detalhe fino,
// pensadas para um projetor de baixa resolução.
// A ordem das partes é a ordem de desenho (de trás para a frente).

import { circle, ellipse, limb, ring } from './figure.js';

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
    // Braço em dois segmentos (ombro → cotovelo → pulso) e mão. O antebraço
    // e a mão acompanham o braço (parent) e o cotovelo.
    { id: 'braco', role: 'manto_maria', pivot: [10, -45], d: limb(10, -45, 17, -36, 7, 6) },
    { id: 'antebraco', parent: 'braco', role: 'manto_maria', pivot: [17, -36], d: limb(17, -36, 27, -44, 6, 5) },
    { id: 'mao', group: 'antebraco', parent: 'braco', role: 'pele', d: circle(29.5, -45.5, 3.4) },
  ],
  // Pontos de ligação (seguem a pose): ver config/poses.json e cenas.json.
  anchors: {
    colo: { x: 23, y: -38, key: 'antebraco', parent: 'braco' }, // o Menino ao colo
    maoD: { x: 29.5, y: -45.5, key: 'antebraco', parent: 'braco' },
    cabeca: { x: 10, y: -55, key: 'cabeca' },
    ombro: { x: 12, y: -46 }, // onde pousa a manta
  },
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
    { id: 'braco', role: 'veste_jose', pivot: [-4, -64], d: limb(-4, -64, -13, -59, 8, 7) },
    { id: 'antebraco', parent: 'braco', role: 'veste_jose', pivot: [-13, -59], d: limb(-13, -59, -24, -56, 7, 6) },
    { id: 'mao', group: 'antebraco', parent: 'braco', role: 'pele', d: circle(-25.5, -56, 4) },
  ],
  anchors: {
    colo: { x: -19, y: -54, key: 'antebraco', parent: 'braco' }, // o Menino ao colo
    maoE: { x: -25.5, y: -56, key: 'antebraco', parent: 'braco' },
    cabeca: { x: 0, y: -86, key: 'cabeca' },
  },
};

// Manjedoura (o Menino é um objeto à parte, mais abaixo).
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
  ],
  anchors: { menino: { x: -4, y: -37 } },
};

// O Menino é um objeto à parte: deitado na manjedoura ou nos braços de
// quem o pega. Usa as unidades da manjedoura (mesma escala); o ponto
// MENINO_CENTRO é o que se prende às mãos e ao brilho.
export const MENINO = {
  name: 'menino',
  height: 46,
  parts: [
    { id: 'aureola', group: 'cabeca', role: 'aureola', halo: true, evenodd: true, d: ring(-14, -38, 10.5, 2.5) },
    // Bracinhos: em repouso ficam escondidos atrás dos panos; ao estender
    // (pose 'bracos_cima') sobem e vêem-se as mãos.
    { id: 'braco_a', role: 'pele', pivot: [-8, -36], d: `${limb(-8, -36, 3, -36, 3.2, 2.6)} ${circle(4, -36, 2.4)}` },
    { id: 'braco_b', role: 'pele', pivot: [-4, -36], d: `${limb(-4, -36, 7, -36, 3.2, 2.6)} ${circle(8, -36, 2.4)}` },
    { id: 'panos', role: 'panos', d: ellipse(3, -36, 15, 6.5) },
    { id: 'cabeca', role: 'pele', pivot: [-14, -38], d: circle(-14, -38, 5.5) },
  ],
};

// Posição do Menino dentro da figura (para o brilho e para o prender às mãos).
export const MENINO_CENTRO = [-4, -37];
