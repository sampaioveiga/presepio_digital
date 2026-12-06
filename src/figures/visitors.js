// Visitantes: pastores, Reis Magos e o anjo. Desenhos originais em
// silhueta, virados para a DIREITA (o renderizador espelha-os quando
// entram pela direita ou quando se vão embora).
// Origem (0, 0) nos pés, ao centro; y negativo para cima.
//
// As partes com o mesmo `group` rodam juntas (ex.: braço + mão + cajado).

import { circle, ellipse, ring } from './figure.js';

// Pernas com pé virado para a frente; rodam na anca para andar.
const PERNA_TRAS = 'M -8 -22 L -2 -22 L -2 -3 L 3 -3 L 4 0 L -8 0 Z';
const PERNA_FRENTE = 'M 0 -22 L 6 -22 L 6 -3 L 11 -3 L 12 0 L 0 0 Z';

// Pastor. `variante`: 'cajado' (bordão de pastor), 'lanterna' ou
// 'cordeiro' (mais velho, de barba, com um cordeiro aos ombros).
function pastor(n, variante) {
  const tunica = `tunica_pastor${n}`;
  const parts = [
    { id: 'perna_tras', role: 'pernas', pivot: [-5, -22], d: PERNA_TRAS },
    { id: 'perna_frente', role: 'pernas', pivot: [3, -22], d: PERNA_FRENTE },
    {
      id: 'capa',
      role: `capa_pastor${n}`,
      pivot: [-2, -72],
      d: 'M -6 -74 C -14 -72 -18 -60 -19 -44 C -20 -34 -19 -26 -17 -18 L -9 -20 C -11 -40 -9 -58 -2 -72 Z',
    },
    {
      id: 'tunica',
      role: tunica,
      d: 'M -14 -16 C -16 -40 -14 -60 -9 -70 C -5 -76 7 -76 11 -70 C 16 -60 18 -40 17 -16 Z',
    },
    { id: 'cinto', role: 'cinto', d: 'M -15 -45 L 16 -45 L 16 -41 L -15 -41 Z' },
    { id: 'cabeca', role: 'pele', pivot: [1, -74], d: circle(1, -82, 8) },
    {
      id: 'lenco',
      group: 'cabeca',
      role: `lenco_pastor${n}`,
      pivot: [1, -74],
      d: 'M -9 -82 C -10 -93 0 -96 8 -92 C 11 -90 11 -86 9 -85 C 4 -88 -3 -88 -6 -82 C -6 -76 -4 -72 -2 -70 L -10 -72 C -11 -76 -10 -79 -9 -82 Z',
    },
  ];

  if (variante === 'cordeiro') {
    parts.push({
      id: 'barba',
      group: 'cabeca',
      role: `barba_pastor${n}`,
      d: 'M -4 -82 C -6 -74 -1 -68 5 -67 C 9 -69 11 -75 9 -81 C 6 -78 0 -78 -4 -82 Z',
    });
    // Cordeiro deitado sobre os ombros (atrás da cabeça), cabeça à frente.
    const cordeiro = [
      { id: 'cordeiro', role: 'la', pivot: [0, -74], d: ellipse(-1, -76, 19, 7.5) },
      { id: 'cordeiro_patas', group: 'cordeiro', role: 'patas_ovelha', d: 'M 6 -76 L 9 -76 L 10 -66 L 7 -66 Z M 10 -77 L 13 -77 L 14 -67 L 11 -67 Z' },
      { id: 'cordeiro_cabeca', group: 'cordeiro', role: 'cara_ovelha', d: 'M 11 -84 C 14 -89 21 -88 22 -83 C 23 -79 20 -76 16 -77 C 13 -78 11 -80 11 -84 Z' },
      { id: 'cordeiro_orelha', group: 'cordeiro', role: 'cara_ovelha', d: 'M 13 -86 C 9 -89 7 -87 8 -85 C 10 -84 12 -84 13 -84 Z' },
    ];
    // O cordeiro fica atrás da cabeça do pastor: insere antes dela.
    const iHead = parts.findIndex((p) => p.id === 'cabeca');
    parts.splice(iHead, 0, cordeiro[0], cordeiro[1]);
    parts.push(cordeiro[2], cordeiro[3]);
    parts.push(
      {
        id: 'braco',
        role: tunica,
        pivot: [2, -68],
        d: 'M 1 -70 C 6 -72 9 -76 11 -81 L 15 -79 C 13 -73 8 -67 3 -64 Z',
      },
      { id: 'mao', group: 'braco', role: 'pele', d: circle(13, -80, 3.3) },
      // Flauta: só aparece quando toca (pose 'flauta' com dx 0; escondida com dx enorme).
      { id: 'flauta', parent: 'braco', role: 'madeira', pivot: [0, 0], d: 'M 6 -80.5 L 27 -75 L 26.5 -72.8 L 5.5 -78.3 Z' },
    );
  } else if (variante === 'lanterna') {
    parts.push(
      {
        id: 'braco',
        role: tunica,
        pivot: [2, -66],
        d: 'M 2 -68 C 8 -62 13 -54 17 -47 L 13 -45 C 9 -51 5 -57 0 -61 Z',
      },
      { id: 'pega', group: 'braco', role: 'metal', pivot: [2, -66], d: 'M 15 -45 L 17 -45 L 17 -40 L 15 -40 Z' },
      {
        id: 'lanterna',
        group: 'braco',
        role: 'metal',
        pivot: [2, -66],
        d: 'M 10 -40 L 22 -40 L 20 -37 L 21 -37 L 21 -27 L 22 -27 L 22 -25 L 10 -25 L 10 -27 L 11 -27 L 11 -37 L 12 -37 Z',
      },
      { id: 'vidro', group: 'braco', role: 'luz_lanterna', pivot: [2, -66], d: 'M 12.5 -35.5 L 19.5 -35.5 L 19.5 -28.5 L 12.5 -28.5 Z' },
      { id: 'mao', group: 'braco', role: 'pele', pivot: [2, -66], d: circle(15, -46, 3.5) },
    );
  } else {
    parts.push(
      {
        id: 'cajado',
        group: 'braco',
        role: 'madeira',
        pivot: [2, -66],
        d: 'M 19 -96 C 19 -108 32 -108 32 -98 L 32 -92 L 28 -92 L 28 -98 C 28 -103 23 -103 23 -96 L 23 0 L 19 0 Z',
      },
      {
        id: 'braco',
        role: tunica,
        pivot: [2, -66],
        d: 'M 2 -68 C 8 -66 14 -62 19 -60 L 17 -55 C 12 -57 6 -60 0 -62 Z',
      },
      { id: 'mao', group: 'braco', role: 'pele', pivot: [2, -66], d: circle(21, -57, 3.6) },
    );
  }

  return {
    name: `pastor${n}`,
    height: 100,
    // Centro da luz (para o brilho da lanterna), em unidades da figura.
    luz: variante === 'lanterna' ? [16, -32] : null,
    luzGrupo: 'braco',
    luzPivo: [2, -66],
    // Ponta da flauta (para as notas luminosas), em unidades da figura.
    flauta: variante === 'cordeiro' ? [27, -74] : null,
    anchors: { cabeca: { x: 1, y: -82, key: 'cabeca' } },
    parts,
  };
}

export const PASTOR1 = pastor(1, 'cajado');
export const PASTOR2 = pastor(2, 'lanterna');
export const PASTOR3 = pastor(3, 'cordeiro');

// Presentes dos Magos: ouro (cofre), incenso (vaso), mirra (urna).
const PRESENTES = {
  ouro: 'M 17 -67 L 33 -67 L 33 -63 L 32 -63 L 32 -53 L 18 -53 L 18 -63 L 17 -63 Z',
  incenso: 'M 20 -54 C 17 -60 19 -67 24 -68 L 23 -72 L 29 -72 L 28 -68 C 33 -67 35 -60 32 -54 Z',
  mirra: 'M 21 -54 L 31 -54 L 28 -60 C 33 -63 33 -71 27 -74 L 27 -77 L 25 -77 L 25 -74 C 19 -71 19 -63 24 -60 Z',
};

// Rei Mago. `barba`: true para desenhar barba; `presente`: chave de PRESENTES.
function mago(n, barba, presente, coroaAlta) {
  const veste = `veste_mago${n}`;
  const pele = `pele_mago${n}`;
  const parts = [
    { id: 'pe_tras', role: 'pernas', d: 'M -9 -4 L -1 -4 L 3 -1 L 3 0 L -9 0 Z' },
    {
      id: 'capa',
      role: `manto_mago${n}`,
      pivot: [-2, -78],
      d: 'M -4 -80 C -16 -76 -22 -50 -26 -20 C -28 -10 -31 -4 -36 0 L -6 0 C -10 -30 -8 -60 -2 -78 Z',
    },
    {
      id: 'veste',
      role: veste,
      d: 'M -14 -2 C -16 -30 -14 -60 -9 -74 C -5 -80 7 -80 11 -74 C 16 -60 18 -30 20 -2 Z',
    },
    { id: 'pe_frente', role: 'pernas', d: 'M 2 -4 L 10 -4 L 15 -1 L 15 0 L 2 0 Z' },
    { id: 'faixa', role: 'ouro', d: 'M -13 -50 L 17 -50 L 17 -45 L -13 -45 Z' },
    { id: 'orla', role: 'ouro', d: 'M -15 -7 L 20 -7 L 20 -2 L -14 -2 Z' },
    { id: 'cabeca', role: pele, pivot: [1, -78], d: circle(1, -86, 8) },
  ];
  if (barba) {
    parts.push({
      id: 'barba',
      group: 'cabeca',
      role: `barba_mago${n}`,
      pivot: [1, -78],
      d: 'M -5 -86 C -7 -77 -2 -70 4 -68 C 9 -70 11 -77 9 -84 C 6 -80 -1 -80 -5 -86 Z',
    });
  }
  parts.push(
    {
      id: 'coroa',
      group: 'cabeca',
      role: 'ouro',
      pivot: [1, -78],
      d: coroaAlta
        ? 'M -8 -91 L -9 -106 L -4 -99 L 1 -110 L 6 -99 L 11 -106 L 10 -91 Z'
        : 'M -8 -91 L -9 -101 L -4 -96 L 1 -103 L 6 -96 L 11 -101 L 10 -91 Z',
    },
    {
      id: 'braco',
      role: veste,
      pivot: [2, -70],
      d: 'M 2 -72 C 10 -68 15 -63 20 -60 L 18 -55 C 12 -58 6 -62 0 -64 Z',
    },
    // O presente segue o braço, mas tem pose própria (para o pousar no chão).
    { id: 'presente', parent: 'braco', role: `presente_mago${n}`, pivot: [0, 0], d: PRESENTES[presente] },
    { id: 'mao', group: 'braco', role: pele, pivot: [2, -70], d: circle(21, -57, 3.6) },
  );
  return { name: `mago${n}`, height: 108, luz: null, presente, anchors: { cabeca: { x: 1, y: -86, key: 'cabeca' } }, parts };
}

export const MAGO1 = mago(1, true, 'ouro', false);
export const MAGO2 = mago(2, false, 'incenso', true);
export const MAGO3 = mago(3, true, 'mirra', false);

// Anjo a anunciar, braço levantado, a pairar (sem pés).
export const ANJO = {
  name: 'anjo',
  height: 96,
  luz: null,
  parts: [
    { id: 'aureola', role: 'aureola', halo: true, evenodd: true, group: 'cabeca', pivot: [0, -66], d: ring(1, -76, 12, 2.5) },
    {
      id: 'asa_tras',
      role: 'asa_tras',
      pivot: [-4, -58],
      d: 'M -4 -60 C -20 -76 -38 -84 -46 -80 C -40 -72 -42 -64 -36 -58 C -40 -54 -38 -48 -30 -46 C -22 -44 -12 -50 -4 -54 Z',
    },
    {
      id: 'veste',
      role: 'veste_anjo',
      d: 'M -11 -64 C -17 -46 -23 -20 -27 0 C -16 -4 -4 2 6 -2 C 14 2 20 -2 22 0 C 18 -22 14 -46 10 -64 C 6 -72 -7 -72 -11 -64 Z',
    },
    {
      id: 'asa_frente',
      role: 'asas',
      pivot: [-2, -58],
      d: 'M -2 -60 C -14 -82 -34 -96 -44 -94 C -38 -86 -38 -78 -32 -72 C -36 -68 -34 -62 -26 -60 C -20 -58 -10 -58 -2 -54 Z',
    },
    { id: 'cabeca', role: 'pele', pivot: [0, -66], d: circle(0, -74, 7.5) },
    {
      id: 'cabelo',
      group: 'cabeca',
      role: 'cabelo_anjo',
      pivot: [0, -66],
      d: 'M -8 -75 C -9 -84 0 -88 7 -84 C 9 -82 9 -79 8 -78 C 2 -81 -4 -79 -6 -72 C -7 -69 -10 -69 -9 -73 Z',
    },
    {
      id: 'braco',
      role: 'veste_anjo',
      pivot: [2, -60],
      d: 'M 1 -63 C 9 -69 15 -77 19 -85 L 24 -83 C 20 -73 14 -63 6 -57 Z',
    },
    { id: 'mao', group: 'braco', role: 'pele', pivot: [2, -60], d: circle(22, -87, 3.6) },
  ],
};

export const VISITANTES = {
  pastor1: PASTOR1,
  pastor2: PASTOR2,
  pastor3: PASTOR3,
  mago1: MAGO1,
  mago2: MAGO2,
  mago3: MAGO3,
};
