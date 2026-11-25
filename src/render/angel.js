// Anjo: aparece devagar por cima da casota (pista "anjo"), paira, bate as
// asas lentamente e tem um brilho suave por trás. O aparecimento usa um
// buffer para a transparência não mostrar as sobreposições das partes.

import { glowSprite, loopFrequency, scaleColor } from '../core/math.js';
import { FadeBuffer, buildFigure, figureStyle } from '../figures/figure.js';
import { ANJO } from '../figures/visitors.js';

const W_ASAS = loopFrequency(4);
const W_PAIRAR = loopFrequency(7.5);
const W_BRACO = loopFrequency(10);

export class Angel {
  constructor(scene) {
    this.cfg = scene.anjo || {};
    this.fig = buildFigure(ANJO);
    this.buffer = new FadeBuffer();
    const r = () => ({ rot: 0, dx: 0, dy: 0 });
    this.pose = { asa_frente: r(), asa_tras: r(), braco: r(), cabeca: r() };
  }

  setTheme(theme) {
    this.style = figureStyle(theme.figuras || {}, scaleColor);
    this.glowCfg = theme.anjo || {};
    this.glow = glowSprite(256, this.glowCfg.corBrilho || '#cfe0ff', [
      [0, 0.7],
      [0.25, 0.35],
      [0.6, 0.08],
      [1, 0],
    ]);
  }

  draw(ctx, t, presence, layout) {
    if (presence <= 0.002 || this.cfg.mostrar === false) return;
    const c = this.cfg;
    const h = layout.size(c.altura ?? 0.5);
    // Desce um pouco enquanto aparece, e paira.
    const x = layout.px(c.x ?? -0.2);
    const y = layout.py(c.y ?? -0.1) - (1 - presence) * h * 0.25 + Math.sin(W_PAIRAR * t) * h * 0.025;
    const flip = !!c.espelhar;

    const flap = Math.sin(W_ASAS * t);
    this.pose.asa_frente.rot = -0.14 * flap;
    this.pose.asa_tras.rot = -0.1 * flap;
    this.pose.braco.rot = 0.06 * Math.sin(W_BRACO * t);
    this.pose.cabeca.rot = 0.03 * Math.sin(W_BRACO * t + 1);

    const I = presence * Number(this.glowCfg.brilho ?? 0.6);
    if (I > 0.002) {
      const R = h * Number(this.glowCfg.raio ?? 0.9);
      const gy = y - h * 0.5;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, I);
      ctx.drawImage(this.glow, x - R, gy - R, R * 2, R * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // Caixa à volta do anjo (asas incluídas), em píxeis.
    this.buffer.draw(ctx, this.fig, this.style, x, y, h, flip, this.pose, presence, h * 1.3, h * 1.25);
  }
}
