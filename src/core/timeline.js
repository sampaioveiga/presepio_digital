// Motor da linha do tempo. Cada pista é uma lista circular de [minuto, valor]:
// depois do último ponto a interpolação continua até ao primeiro ponto do
// ciclo seguinte, por isso o fim coincide sempre com o início.

import { clamp, smoothstep } from './math.js';

export class Timeline {
  constructor(cfg) {
    this.duration = Number(cfg.duracaoMinutos) || 60;
    this.warnings = [];
    this.tracks = new Map();

    const tracks = cfg.pistas || {};
    for (const name of Object.keys(tracks)) {
      if (name.startsWith('_')) continue;
      const keys = this._parseTrack(name, tracks[name]);
      if (keys) this.tracks.set(name, keys);
    }

    this.phases = (cfg.fases || [])
      .filter((f) => typeof f.inicio === 'number')
      .map((f) => ({ start: f.inicio, name: String(f.nome ?? '') }))
      .sort((a, b) => a.start - b.start);

    this._missing = new Set();
    this.derived = new Map(); // pistas calculadas a partir da narrativa
    for (const w of this.warnings) console.warn('[linha do tempo]', w);
  }

  _parseTrack(name, raw) {
    if (!Array.isArray(raw) || raw.length === 0) {
      this.warnings.push(`pista "${name}" vazia ou inválida`);
      return null;
    }
    const d = this.duration;
    const keys = [];
    for (const k of raw) {
      if (!Array.isArray(k) || typeof k[0] !== 'number' || typeof k[1] !== 'number') {
        this.warnings.push(`pista "${name}": ponto inválido ${JSON.stringify(k)}`);
        continue;
      }
      let m = k[0];
      if (m >= d) {
        // Um ponto no fim do ciclo (ex.: minuto 15) é o mesmo que no minuto 0.
        m = m % d;
        const atZero = raw.find((o) => Array.isArray(o) && o[0] === 0);
        if (atZero) {
          if (atZero[1] !== k[1]) this.warnings.push(`pista "${name}": valor no minuto ${k[0]} difere do minuto 0 (usado o do minuto 0)`);
          continue;
        }
      }
      keys.push({ m, v: k[1], linear: k[2] === 'linear' });
    }
    keys.sort((a, b) => a.m - b.m);
    return keys.length ? keys : null;
  }

  // Pista calculada por uma função do tempo (segundos do ciclo). Tem
  // prioridade sobre a pista com o mesmo nome em timeline.json.
  derive(name, fn) {
    this.derived.set(name, fn);
    if (!this.tracks.has(name)) this.tracks.set(name, [{ m: 0, v: 0, linear: false }]);
  }

  // Valor da pista no minuto dado (circular).
  value(name, minute) {
    const fn = this.derived.get(name);
    if (fn) {
      const d = this.duration;
      return fn((((minute % d) + d) % d) * 60);
    }
    const keys = this.tracks.get(name);
    if (!keys) {
      if (!this._missing.has(name)) {
        this._missing.add(name);
        console.warn(`[linha do tempo] pista "${name}" não existe; a usar 0`);
      }
      return 0;
    }
    if (keys.length === 1) return keys[0].v;

    const d = this.duration;
    const m = ((minute % d) + d) % d;
    const n = keys.length;

    let a, b, ma, mb;
    if (m < keys[0].m) {
      a = keys[n - 1]; b = keys[0];
      ma = a.m - d; mb = b.m;
    } else if (m >= keys[n - 1].m) {
      a = keys[n - 1]; b = keys[0];
      ma = a.m; mb = b.m + d;
    } else {
      let i = 0;
      while (i < n - 1 && keys[i + 1].m <= m) i++;
      a = keys[i]; b = keys[i + 1];
      ma = a.m; mb = b.m;
    }
    const span = mb - ma;
    if (span <= 0) return b.v;
    let k = clamp((m - ma) / span, 0, 1);
    if (!a.linear) k = smoothstep(k);
    return a.v + (b.v - a.v) * k;
  }

  phaseIndexAt(minute) {
    let idx = this.phases.length - 1;
    for (let i = 0; i < this.phases.length; i++) {
      if (this.phases[i].start <= minute) idx = i;
    }
    return idx;
  }

  phaseAt(minute) {
    return this.phases[this.phaseIndexAt(minute)] || { start: 0, name: '' };
  }
}
