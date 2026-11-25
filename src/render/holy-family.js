// Personagens fixas: Sagrada Família e o brilho da manjedoura.
// (No marco 2 juntam-se o boi, o burro e as micro-animações.)

import { glowSprite, loopFrequency, scaleColor } from '../core/math.js';
import { buildFigure, drawFigure, figureStyle } from '../figures/figure.js';
import { JOSE, MANJEDOURA, MARIA, MENINO_CENTRO } from '../figures/holy-family.js';

const W_GLOW = loopFrequency(8);

export class HolyFamily {
  constructor(scene) {
    this.cfg = scene.sagradaFamilia || {};
    this.figs = {
      maria: buildFigure(MARIA),
      jose: buildFigure(JOSE),
      manjedoura: buildFigure(MANJEDOURA),
    };
    // Ordem de desenho (de trás para a frente).
    this.order = ['jose', 'maria', 'manjedoura'];
  }

  setTheme(theme) {
    this.style = figureStyle(theme.figuras || {}, scaleColor);
    this.glowCfg = theme.luzManjedoura || {};
    this.glow = glowSprite(256, this.glowCfg.cor || '#ffc76a', [
      [0, 0.85],
      [0.2, 0.5],
      [0.5, 0.15],
      [1, 0],
    ]);
  }

  _place(name, layout) {
    const p = this.cfg[name] || {};
    return {
      x: layout.px(p.x ?? 0.5),
      y: layout.py(p.y ?? 1),
      h: layout.size(p.altura ?? 0.4),
      flip: !!p.espelhar,
    };
  }

  draw(ctx, t, glowIntensity, layout) {
    // Brilho da manjedoura, por trás das figuras.
    const m = this._place('manjedoura', layout);
    const fig = this.figs.manjedoura;
    const s = m.h / fig.height;
    const bx = m.x + MENINO_CENTRO[0] * s * (m.flip ? -1 : 1);
    const by = m.y + MENINO_CENTRO[1] * s;
    const I = glowIntensity * Number(this.glowCfg.brilho ?? 1) * (1 + 0.06 * Math.sin(W_GLOW * t));
    if (I > 0.001) {
      const R = layout.size(this.glowCfg.raio ?? 0.5);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, I);
      ctx.drawImage(this.glow, bx - R, by - R, R * 2, R * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    for (const name of this.order) {
      const p = this._place(name, layout);
      drawFigure(ctx, this.figs[name], this.style, p.x, p.y, p.h, p.flip);
    }
  }
}
