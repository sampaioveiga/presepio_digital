// Pirilampos (evento "pirilampos" da agenda): alguns pontos de luz a vaguear
// junto à casota (de um lado ou do outro, nunca sobre ela), com trajetórias
// suaves (ruído) e brilho a pulsar devagar — sem piscar rápido.
// Número máximo fixo; tudo é função do tempo.

import { clamp, glowSprite } from '../core/math.js';
import { Noise } from '../core/noise.js';

export class Fireflies {
  constructor(scene, events, seed, cycleSeconds) {
    this.cfg = scene.pirilampos || {};
    this.ev = events.get('pirilampos');
    const n = Math.max(0, Math.floor(this.cfg.maximo ?? 6));
    this.flies = [];
    for (let i = 0; i < n; i++) {
      this.flies.push({
        nx: new Noise(seed + 3000 + i * 7, 3.5 + 0.6 * i, cycleSeconds, 2),
        ny: new Noise(seed + 3001 + i * 7, 4.2 + 0.5 * i, cycleSeconds, 2),
        glow: new Noise(seed + 3002 + i * 7, 2.2 + 0.3 * i, cycleSeconds),
      });
    }
  }

  setTheme(theme) {
    const p = theme.pirilampos || {};
    this.sprite = glowSprite(64, p.cor || '#d8ff7a', [
      [0, 1],
      [0.15, 0.7],
      [0.45, 0.15],
      [1, 0],
    ]);
    this.bright = Number(p.brilho ?? 0.85);
  }

  draw(ctx, t, layout) {
    const k = this.ev.at(t);
    if (k < 0 || !this.flies.length) return;
    const fade = clamp(Math.min(k, 1 - k) / 0.15, 0, 1);
    const left = this.ev.r1 < 0.5;
    // Zona: uma faixa ao lado da casota, entre meia altura e o chão.
    const w = layout.cw * 0.32;
    const x0 = left ? layout.cx - layout.cw * 0.06 - w : layout.cx + layout.cw * 1.06;
    const y0 = layout.cy + layout.ch * 0.4, h = layout.ch * 0.55;
    const d = (layout.H / 720) * 14;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.flies.length; i++) {
      const f = this.flies[i];
      const x = x0 + w * (0.5 + 0.5 * f.nx.at(t));
      const y = y0 + h * (0.5 + 0.45 * f.ny.at(t));
      const a = fade * this.bright * (0.25 + 0.75 * (0.5 + 0.5 * f.glow.at(t)));
      if (a < 0.02) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(this.sprite, x - d / 2, y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
