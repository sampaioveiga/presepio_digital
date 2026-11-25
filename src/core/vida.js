// Interruptores e parâmetros da "vida" da cena (config/vida.json).
// `on` é o interruptor global (tecla V); cada efeito tem o seu `ativo`.
// Com tudo desligado, a cena fica igual à do marco 2 (para comparar).

import { Noise } from './noise.js';

export class Vida {
  constructor(cfg, seed, cycleSeconds) {
    this.cfg = cfg || {};
    this.on = true;
    this.cycle = cycleSeconds;
    this.seed = seed;
    const px = this.p('parallax');
    this._camX = new Noise(seed + 501, Number(px.periodoSeg ?? 75), cycleSeconds, 2);
    this._camY = new Noise(seed + 502, Number(px.periodoSeg ?? 75) * 1.3, cycleSeconds, 2);
    this.camX = 0;
    this.camY = 0;
  }

  // Parâmetros de um efeito (objeto vazio se não existir).
  p(name) {
    return this.cfg[name] || {};
  }

  is(name) {
    return this.on && this.p(name).ativo !== false;
  }

  // Deslocamento de um plano (`ceu`, `longe`, `meio`, `casota`), em píxeis.
  planeFactor(name) {
    const pl = this.p('parallax').planos || {};
    return Number(pl[name] ?? 0);
  }

  // Atualiza a deriva da câmara (uma vez por frame).
  update(t, scale) {
    if (!this.is('parallax')) {
      this.camX = this.camY = 0;
      return;
    }
    const A = Number(this.p('parallax').amplitudePx ?? 5) * scale;
    this.camX = A * this._camX.at(t);
    this.camY = A * 0.45 * this._camY.at(t);
  }

  status() {
    if (!this.on) return 'desligada (V)';
    const names = Object.keys(this.cfg).filter((k) => !k.startsWith('_') && typeof this.cfg[k] === 'object');
    const off = names.filter((k) => this.cfg[k].ativo === false);
    return off.length ? `ligada, exceto ${off.join(', ')}` : 'ligada';
  }
}
