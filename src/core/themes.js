// Rotação de temas: um tema por ciclo (1-2-3-4-1…) e transição suave na
// emenda entre ciclos.
//
// A transição mistura os dois temas (cores, números, degradês) e é aplicada
// em `passos` degraus ao longo de `transicaoSeg`: os sprites e estilos só são
// refeitos a cada degrau (não a cada frame), e cada degrau muda tão pouco que
// não se nota.

import { clamp, parseHex } from './math.js';

const HEX = /^#[0-9a-f]{6}$/i;

const toHex = (r, g, b) =>
  '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

function mixHex(a, b, k) {
  const A = parseHex(a), B = parseHex(b);
  return toHex(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
}

// Céu como lista de paragens [[pos, cor], …] (o sólido vira degradê plano).
function skyStops(ceu = {}) {
  if (ceu.tipo === 'degrade' && Array.isArray(ceu.cores) && ceu.cores.length) {
    return [...ceu.cores].sort((x, y) => x[0] - y[0]);
  }
  const c = ceu.cor || '#000000';
  return [[0, c], [1, c]];
}

function sampleStops(stops, pos) {
  if (pos <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [p1, c1] = stops[i];
    if (pos <= p1) {
      const [p0, c0] = stops[i - 1];
      return mixHex(c0, c1, p1 > p0 ? (pos - p0) / (p1 - p0) : 1);
    }
  }
  return stops[stops.length - 1][1];
}

function mixSky(a, b, k) {
  const sa = skyStops(a), sb = skyStops(b);
  const pos = [...new Set([...sa, ...sb].map((s) => s[0]))].sort((x, y) => x - y);
  return { tipo: 'degrade', cores: pos.map((p) => [p, mixHex(sampleStops(sa, p), sampleStops(sb, p), k)]) };
}

// Cores das figuras: um papel que só existe num tema usa o "padrao" do outro.
function mixFigureColors(a = {}, b = {}, k) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const role of keys) {
    if (role.startsWith('_')) continue;
    const ca = a[role] ?? a.padrao ?? b[role];
    const cb = b[role] ?? b.padrao ?? a[role];
    out[role] = HEX.test(ca) && HEX.test(cb) ? mixHex(ca, cb, k) : k < 0.5 ? ca : cb;
  }
  return out;
}

function mixValue(a, b, k, key) {
  if (a === undefined) return b;
  if (b === undefined) return a;
  if (key === 'ceu') return mixSky(a, b, k);
  if (key === 'cores' && typeof a === 'object' && !Array.isArray(a)) return mixFigureColors(a, b, k);
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
  if (typeof a === 'string' && typeof b === 'string' && HEX.test(a) && HEX.test(b)) return mixHex(a, b, k);
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const out = {};
    for (const kk of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (kk.startsWith('_')) continue;
      out[kk] = mixValue(a[kk], b[kk], k, kk);
    }
    return out;
  }
  return k < 0.5 ? a : b;
}

export function mixThemes(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return mixValue(a, b, k, '');
}

export class ThemeRotation {
  constructor(names, themes, settings, cycleSeconds) {
    this.names = names;
    this.themes = themes;
    this.enabled = settings.rodarTemas !== false && names.length > 1;
    this.T = clamp(Number(settings.transicaoTemaSeg ?? 60), 0, cycleSeconds * 0.9);
    this.steps = Math.max(1, Math.round(Number(settings.transicaoPassos ?? 40)));
    this.offset = 0; // índice do tema no ciclo 0
    this.fixed = names[0]; // tema usado quando a rotação está desligada
    this._from = '';
    this._to = '';
    this._step = -1;
    this.label = '';
  }

  nameAt(loop) {
    const n = this.names.length;
    return this.names[(((this.offset + loop) % n) + n) % n];
  }

  // Faz com que o ciclo `loop` mostre o tema `name` (tecla T, ?tema=).
  setCurrent(name, loop) {
    const i = Math.max(0, this.names.indexOf(name));
    const n = this.names.length;
    this.offset = (((i - loop) % n) + n) % n;
    this.fixed = this.names[i];
    this._step = -1;
  }

  // Devolve o tema a aplicar, ou null se nada mudou desde o último frame.
  update(t, loop, cycle) {
    let from = this.nameAt(loop), to = from, k = 0;
    if (this.enabled && this.T > 0) {
      const half = this.T / 2;
      if (t >= cycle - half) {
        to = this.nameAt(loop + 1);
        k = (t - (cycle - half)) / this.T;
      } else if (t < half && loop > 0) {
        // (no primeiro ciclo depois de arrancar não há tema anterior)
        from = this.nameAt(loop - 1);
        k = (t + half) / this.T;
      }
    } else if (!this.enabled) {
      from = to = this.fixed;
    }
    k = clamp(k, 0, 1);
    k = k * k * (3 - 2 * k); // easing
    const step = from === to ? 0 : Math.round(k * this.steps);
    if (from === this._from && to === this._to && step === this._step) return null;
    this._from = from;
    this._to = to;
    this._step = step;
    const ks = step / this.steps;
    this.label = from === to || ks <= 0 ? from : ks >= 1 ? to : `${from} → ${to} ${Math.round(ks * 100)}%`;
    if (from === to || ks <= 0) return this.themes[from];
    if (ks >= 1) return this.themes[to];
    return mixThemes(this.themes[from], this.themes[to], ks);
  }

  get current() {
    return this.label;
  }
}
