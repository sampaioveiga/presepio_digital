// Figuras da aldeia (Fase 4): silhuetas originais, no estilo das outras,
// viradas para a DIREITA. Origem (0, 0) nos pés; y negativo para cima.
// Formas largas e simples: vão ser pequenas e projetadas.

import { circle, ellipse } from './figure.js';

const PE_TRAS = 'M -8 -4 L 0 -4 L 3 -1 L 3 0 L -8 0 Z';
const PE_FRENTE = 'M 1 -4 L 9 -4 L 13 -1 L 13 0 L 1 0 Z';
const PERNA_TRAS = 'M -7 -24 L -1 -24 L -1 -3 L 4 -3 L 5 0 L -7 0 Z';
const PERNA_FRENTE = 'M 1 -24 L 7 -24 L 7 -3 L 12 -3 L 13 0 L 1 0 Z';

// Mulher: saia comprida, avental, blusa, lenço.
function mulher(n, extra) {
  return [
    { id: 'pe_tras', role: 'pernas', d: PE_TRAS },
    { id: 'pe_frente', role: 'pernas', d: PE_FRENTE },
    { id: 'saia', role: `saia_aldeia${n}`, d: 'M -15 -2 C -16 -20 -14 -40 -10 -52 L 12 -52 C 15 -40 17 -20 18 -2 Z' },
    { id: 'avental', role: 'avental', d: 'M -1 -50 L 12 -50 C 14 -35 15 -18 15 -6 L 1 -6 C 1 -20 0 -36 -1 -50 Z' },
    { id: 'corpo', role: `blusa_aldeia${n}`, d: 'M -10 -52 C -10 -64 -6 -72 1 -73 C 8 -72 12 -64 12 -52 Z' },
    ...(extra.before || []),
    { id: 'cabeca', role: 'pele', pivot: [1, -73], d: circle(1, -80, 7.5) },
    {
      id: 'lenco',
      group: 'cabeca',
      role: `lenco_aldeia${n}`,
      d: 'M -8 -80 C -9 -90 -1 -93 6 -90 C 10 -88 10 -84 9 -82 C 4 -86 -3 -86 -6 -79 C -7 -75 -6 -72 -4 -71 L -10 -72 C -10 -75 -9 -78 -8 -80 Z',
    },
    ...(extra.after || []),
  ];
}

// Homem: calças, túnica/colete, barrete.
function homem(n, extra) {
  return [
    { id: 'perna_tras', role: 'calcas', pivot: [-4, -24], d: PERNA_TRAS },
    { id: 'perna_frente', role: 'calcas', pivot: [4, -24], d: PERNA_FRENTE },
    ...(extra.back || []),
    { id: 'corpo', role: `tunica_aldeia${n}`, d: 'M -12 -22 C -14 -42 -12 -60 -8 -70 C -4 -76 6 -76 10 -70 C 14 -60 15 -42 14 -22 Z' },
    { id: 'cinta', role: 'cinto', d: 'M -13 -42 L 14 -42 L 14 -38 L -13 -38 Z' },
    { id: 'cabeca', role: 'pele', pivot: [1, -74], d: circle(1, -81, 7.5) },
    {
      id: 'barrete',
      group: 'cabeca',
      role: 'barrete',
      d: 'M -8 -83 C -7 -93 5 -95 9 -89 C 12 -86 15 -82 17 -79 C 12 -80 9 -82 8 -84 Z',
    },
    ...(extra.after || []),
  ];
}

export const PADEIRA = {
  name: 'padeira',
  height: 100,
  parts: mulher(1, {
    after: [
      { id: 'braco', role: 'blusa_aldeia1', pivot: [3, -66], d: 'M 3 -68 C 8 -64 12 -60 15 -54 L 11 -51 C 9 -56 6 -60 1 -63 Z' },
      // Pá do forno (comprida) com o pão (escondido até sair).
      { id: 'pa', group: 'braco', role: 'madeira', d: 'M 12 -55 L 46 -50 L 46 -47.5 L 12 -52.5 Z M 46 -53 L 60 -51.5 L 60 -45 L 46 -46.5 Z' },
      { id: 'pao', parent: 'braco', role: 'pao', pivot: [0, 0], d: ellipse(53, -54, 6, 3.5) },
      { id: 'mao', group: 'braco', role: 'pele', d: circle(14, -52, 3.3) },
    ],
  }),
};

export const LAVADEIRA = {
  name: 'lavadeira',
  height: 100,
  parts: mulher(2, {
    after: [
      // Trouxa de roupa à cabeça, segura com uma mão.
      { id: 'trouxa', group: 'cabeca', role: 'trouxa', d: `${ellipse(1, -92, 12, 5.5)} M -9 -95 C -4 -101 6 -101 11 -95 Z` },
      { id: 'braco', role: 'blusa_aldeia2', pivot: [3, -66], d: 'M 3 -68 C 7 -74 9 -82 9 -90 L 13 -90 C 13 -81 11 -72 6 -64 Z' },
      { id: 'mao', group: 'braco', role: 'pele', d: circle(11, -91, 3) },
    ],
  }),
};

export const AGUADEIRO = {
  name: 'aguadeiro',
  height: 100,
  parts: homem(1, {
    after: [
      // Cântaro ao ombro, seguro com a mão por cima.
      { id: 'cantaro', parent: 'braco', role: 'cantaro', pivot: [0, 0], d: 'M 3 -84 C -1 -90 1 -98 7 -99 L 7 -102 L 13 -102 L 13 -99 C 19 -98 21 -90 17 -84 C 14 -80 6 -80 3 -84 Z' },
      { id: 'braco', role: 'tunica_aldeia1', pivot: [3, -66], d: 'M 3 -68 C 7 -72 10 -78 11 -84 L 15 -83 C 14 -76 11 -69 6 -63 Z' },
      { id: 'mao', group: 'braco', role: 'pele', d: circle(13, -85, 3.2) },
    ],
  }),
};

export const MOLEIRO = {
  name: 'moleiro',
  height: 100,
  parts: homem(2, {
    back: [
      // Saco de farinha às costas (segue o corpo com atraso).
      { id: 'saco', role: 'saco', pivot: [-6, -74], d: 'M -19 -80 C -26 -70 -26 -52 -17 -46 C -10 -44 -3 -49 -2 -56 L -4 -77 C -8 -82 -15 -84 -19 -80 Z' },
    ],
    after: [
      { id: 'braco', role: 'tunica_aldeia2', pivot: [3, -66], d: 'M 3 -68 C 0 -74 -4 -78 -8 -80 L -6 -84 C -1 -82 4 -76 7 -70 Z' },
      { id: 'mao', group: 'braco', role: 'pele', d: circle(-8, -82, 3.2) },
    ],
  }),
};

export const VIAJANTE = {
  name: 'viajante',
  height: 100,
  luz: [17, -32],
  luzGrupo: 'braco',
  luzPivo: [3, -66],
  parts: homem(3, {
    back: [
      { id: 'capa', role: 'capa_viajante', pivot: [-2, -72], d: 'M -6 -74 C -16 -70 -20 -52 -20 -30 C -20 -24 -19 -20 -17 -18 L -8 -22 C -10 -42 -8 -60 -2 -72 Z' },
    ],
    after: [
      { id: 'braco', role: 'tunica_aldeia3', pivot: [3, -66], d: 'M 3 -68 C 9 -62 13 -54 16 -46 L 12 -44 C 9 -51 6 -57 1 -61 Z' },
      { id: 'pega', group: 'braco', role: 'metal', d: 'M 16 -44 L 18 -44 L 18 -40 L 16 -40 Z' },
      { id: 'lanterna', group: 'braco', role: 'metal', d: 'M 11 -40 L 23 -40 L 21 -37 L 22 -37 L 22 -27 L 23 -27 L 23 -25 L 11 -25 L 11 -27 L 12 -27 L 12 -37 L 13 -37 Z' },
      { id: 'vidro', group: 'braco', role: 'luz_lanterna', d: 'M 13.5 -35.5 L 20.5 -35.5 L 20.5 -28.5 L 13.5 -28.5 Z' },
      { id: 'mao', group: 'braco', role: 'pele', d: circle(15, -45, 3.3) },
    ],
  }),
};

// Galinha (pormenor mínimo junto às casas).
export const GALINHA = {
  name: 'galinha',
  height: 22,
  parts: [
    { id: 'patas', role: 'patas_coruja', d: 'M -2 -5 L -1 -5 L -1 0 L -2 0 Z M 2 -5 L 3 -5 L 3 0 L 2 0 Z' },
    { id: 'cauda', role: 'galinha', d: 'M -9 -12 C -14 -18 -14 -22 -10 -21 C -9 -17 -7 -15 -5 -13 Z' },
    { id: 'corpo', role: 'galinha', d: ellipse(-1, -10, 9, 6) },
    { id: 'cabeca', role: 'galinha', pivot: [5, -12], d: circle(8, -16, 3.2) },
    { id: 'crista', group: 'cabeca', role: 'crista', d: 'M 6 -19 L 7 -22 L 8.5 -19.5 L 10 -21.5 L 10.5 -18 Z' },
    { id: 'bico', group: 'cabeca', role: 'bico', d: 'M 11 -16.5 L 14 -15.5 L 11 -14.5 Z' },
  ],
};

// Criança: o mesmo desenho do homem (túnica e barrete), pequena (altura na config).
export const CRIANCA = { name: 'crianca', height: 100, parts: homem(3, {}) };

export const ALDEOES = { padeira: PADEIRA, lavadeira: LAVADEIRA, aguadeiro: AGUADEIRO, moleiro: MOLEIRO, viajante: VIAJANTE, crianca: CRIANCA };

