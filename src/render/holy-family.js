// Interior da casota: boi e burro (atrás), brilho da manjedoura e a Sagrada
// Família, com micro-animações lentas (cabeças, cauda, orelhas).
// Todos os movimentos são funções do tempo do ciclo com períodos que dividem
// a hora; os gestos ocasionais vêm dos eventos (boiCabeca, burroOrelhas).

import { TAU, glowSprite, loopFrequency, scaleColor } from '../core/math.js';
import { BOI, BURRO } from '../figures/animals.js';
import { buildFigure, drawFigure, figureStyle } from '../figures/figure.js';
import { JOSE, MANJEDOURA, MARIA, MENINO_CENTRO } from '../figures/holy-family.js';

const W_GLOW = loopFrequency(8);
const W_MARIA = loopFrequency(14);
const W_JOSE = loopFrequency(17);
const W_MENINO = loopFrequency(7);
const W_RUMINAR = loopFrequency(2.4);
const W_CAUDA = loopFrequency(11);
const W_BURRO = loopFrequency(13);
const W_ORELHAS = loopFrequency(5);

// 0 → 1 → 0, suave (para gestos).
const bump = (k) => {
  const s = Math.sin(Math.PI * k);
  return s * s;
};

export class HolyFamily {
  constructor(scene, events) {
    this.cfg = { ...(scene.animais || {}), ...(scene.sagradaFamilia || {}) };
    this.anim = scene.microAnimacoes || {};
    this.figs = {
      boi: buildFigure(BOI),
      burro: buildFigure(BURRO),
      maria: buildFigure(MARIA),
      jose: buildFigure(JOSE),
      manjedoura: buildFigure(MANJEDOURA),
    };
    this.behind = ['boi', 'burro'];
    this.front = ['jose', 'maria', 'manjedoura'];
    this.evBoi = events.get('boiCabeca');
    this.evBurro = events.get('burroOrelhas');
    // Poses reutilizadas (sem alocar por frame).
    this.poses = {
      maria: { cabeca: { rot: 0, dx: 0, dy: 0 } },
      jose: { cabeca: { rot: 0, dx: 0, dy: 0 } },
      manjedoura: { cabeca: { rot: 0, dx: 0, dy: 0 } },
      boi: { cabeca: { rot: 0, dx: 0, dy: 0 }, cauda: { rot: 0, dx: 0, dy: 0 } },
      burro: { cabeca: { rot: 0, dx: 0, dy: 0 }, orelhas: { rot: 0, dx: 0, dy: 0 }, cauda: { rot: 0, dx: 0, dy: 0 } },
    };
    this._p = { x: 0, y: 0, h: 0, flip: false };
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
    const o = this._p;
    o.x = layout.px(p.x ?? 0.5);
    o.y = layout.py(p.y ?? 1);
    o.h = layout.size(p.altura ?? 0.4);
    o.flip = !!p.espelhar;
    o.visible = p.mostrar !== false;
    return o;
  }

  _animate(t) {
    const A = Number(this.anim.intensidade ?? 1);
    const P = this.poses;
    P.maria.cabeca.rot = A * 0.05 * Math.sin(W_MARIA * t);
    P.jose.cabeca.rot = A * 0.04 * Math.sin(W_JOSE * t + 1.3);
    P.manjedoura.cabeca.dx = A * 0.8 * Math.sin(W_MENINO * t);

    // Boi: rumina (cabeça mexe muito pouco) e de vez em quando levanta a
    // cabeça para a estrela.
    let boiHead = A * 0.015 * Math.sin(W_RUMINAR * t);
    const kb = this.evBoi.at(t);
    if (kb >= 0) boiHead -= 0.28 * bump(kb);
    P.boi.cabeca.rot = boiHead;
    P.boi.cauda.rot = A * 0.12 * Math.sin(W_CAUDA * t);

    // Burro: cabeça lenta; orelhas com um tremor ocasional.
    P.burro.cabeca.rot = A * 0.03 * Math.sin(W_BURRO * t);
    let ears = A * 0.04 * Math.sin(W_ORELHAS * t);
    const ko = this.evBurro.at(t);
    if (ko >= 0) ears += 0.3 * Math.sin(ko * TAU * 3) * bump(ko);
    P.burro.orelhas.rot = ears;
    P.burro.cauda.rot = A * 0.1 * Math.sin(W_CAUDA * t + 2);
  }

  _drawList(ctx, list, layout) {
    for (const name of list) {
      const p = this._place(name, layout);
      if (!p.visible) continue;
      drawFigure(ctx, this.figs[name], this.style, p.x, p.y, p.h, p.flip, this.poses[name]);
    }
  }

  draw(ctx, t, glowIntensity, layout) {
    this._animate(t);
    this._drawList(ctx, this.behind, layout);

    // Brilho da manjedoura: por cima dos animais, por trás da família.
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

    this._drawList(ctx, this.front, layout);
  }
}
