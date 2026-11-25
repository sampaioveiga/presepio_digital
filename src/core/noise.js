// Ruído suave periódico no ciclo ("value noise" 1D com semente).
//
// Dentro do ciclo nada se repete; no fim do ciclo o ruído volta exatamente ao
// valor do início, por isso a emenda fim→início continua invisível e o mesmo minuto
// mostra sempre o mesmo (reproduzível com a semente).
//
// Tudo é pré-calculado no construtor; avaliar não aloca memória.

import { TAU, hash01 } from './math.js';

// Interpolação quíntica (derivada e 2.ª derivada nulas nos nós): sem "cantos".
const fade = (k) => k * k * k * (k * (k * 6 - 15) + 10);

export class Noise {
  // periodSec: escala típica das variações (≈ tempo entre picos).
  // octaves: 1 ou 2 (a segunda, com metade da amplitude e o dobro da frequência).
  constructor(seed, periodSec, cycleSeconds = 3600, octaves = 1) {
    this.n = Math.max(2, Math.round(cycleSeconds / Math.max(0.05, periodSec)));
    this.k = this.n / cycleSeconds;
    this.seed = seed | 0;
    this.octaves = octaves;
  }

  _value(x, n, salt) {
    const i = Math.floor(x);
    const f = x - i;
    const a = ((i % n) + n) % n;
    const b = (a + 1) % n;
    const va = hash01(this.seed + salt, a) * 2 - 1;
    const vb = hash01(this.seed + salt, b) * 2 - 1;
    return va + (vb - va) * fade(f);
  }

  // Valor em [-1, 1] no instante t (segundos do ciclo).
  at(t) {
    const x = t * this.k;
    let v = this._value(x, this.n, 0);
    if (this.octaves > 1) v = (v + 0.5 * this._value(x * 2, this.n * 2, 977)) / 1.5;
    return v;
  }
}

// Oscilação "orgânica": um seno cujo período deriva lentamente (o ruído
// empurra a fase) e cuja amplitude respira. Periódica no ciclo.
export class Wobble {
  constructor(seed, periodSec, cycleSeconds = 3600, { warp = 1.2, ampMod = 0.35 } = {}) {
    const k = Math.max(1, Math.round(cycleSeconds / periodSec));
    this.w = (TAU * k) / cycleSeconds;
    this.phase = hash01(seed, 1) * TAU;
    this.warp = warp;
    this.ampMod = ampMod;
    this.phaseNoise = new Noise(seed + 11, periodSec * 2.7, cycleSeconds);
    this.ampNoise = new Noise(seed + 23, periodSec * 4.3, cycleSeconds);
  }

  // Fase atual (para quem precisa de sin e |sin| da mesma fase).
  phaseAt(t) {
    return this.w * t + this.phase + this.warp * this.phaseNoise.at(t);
  }

  // Multiplicador de amplitude (≈ 1 ± ampMod).
  ampAt(t) {
    return 1 + this.ampMod * this.ampNoise.at(t);
  }

  at(t) {
    return Math.sin(this.phaseAt(t)) * this.ampAt(t);
  }
}

// Tremeluzir de uma chama/luz quente: ruído rápido + lento, em [-1, 1].
export class Flicker {
  constructor(seed, cycleSeconds = 3600, speed = 1) {
    this.fast = new Noise(seed + 101, 0.18 / speed, cycleSeconds, 2);
    this.slow = new Noise(seed + 202, 1.6 / speed, cycleSeconds);
  }

  at(t) {
    return 0.55 * this.fast.at(t) + 0.45 * this.slow.at(t);
  }
}

// Curvas de gesto (k de 0 a 1 → 0..1..0), sem nada linear.
// Sobe com ligeiro excesso (follow-through), mantém, desce suave.
export function gesture(k, rise = 0.3, fall = 0.3, overshoot = 0.12) {
  if (k <= 0 || k >= 1) return 0;
  if (k < rise) {
    const u = k / rise;
    // easeOutBack suave
    const c = overshoot * 10;
    const v = 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);
    return v;
  }
  if (k > 1 - fall) {
    const u = (1 - k) / fall;
    return u * u * (3 - 2 * u);
  }
  return 1;
}
