// Anjo: aparece devagar por cima da casota (pista "anjo"), paira, bate as
// asas lentamente e tem um brilho suave por trás. O aparecimento usa um
// buffer para a transparência não mostrar as sobreposições das partes.

import { glowSprite, loopFrequency, scaleColor } from '../core/math.js';
import { Wobble } from '../core/noise.js';
import { FadeBuffer, buildFigure, figureStyle } from '../figures/figure.js';
import { ANJO } from '../figures/visitors.js';

// Frequências (rad/s) com períodos que dividem o ciclo; calculadas no
// construtor, porque dependem da duração do ciclo (timeline.json).
let W_ASAS = 0;
let W_PAIRAR = 0;
let W_BRACO = 0;

export class Angel {
  constructor(scene, vida, seed, cycleSeconds) {
    W_ASAS = loopFrequency(4, cycleSeconds);
    W_PAIRAR = loopFrequency(7.5, cycleSeconds);
    W_BRACO = loopFrequency(10, cycleSeconds);
    this.vida = vida;
    this.cfg = scene.anjo || {};
    this.fig = buildFigure(ANJO);
    this.buffer = new FadeBuffer();
    const r = () => ({ rot: 0, dx: 0, dy: 0, sy: 1 });
    this.pose = { _corpo: r(), asa_frente: r(), asa_tras: r(), braco: r(), cabeca: r() };
    const V = vida.p('variacao');
    const o = { warp: Number(V.derivaPeriodo ?? 1.2), ampMod: Number(V.derivaAmplitude ?? 0.35) };
    this.wAsas = new Wobble(seed + 601, 4, cycleSeconds, { warp: o.warp * 0.6, ampMod: o.ampMod * 0.5 });
    this.wPairar = new Wobble(seed + 602, 7.5, cycleSeconds, o);
    this.wBraco = new Wobble(seed + 603, 10, cycleSeconds, o);
    this.wCabeca = new Wobble(seed + 604, 12, cycleSeconds, o);
    this.wRespira = new Wobble(seed + 605, 4.6, cycleSeconds, { warp: 0.6, ampMod: 0.25 });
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
    const v = this.vida;
    const org = v.is('variacao');
    const pf = v.is('parallax') ? v.planeFactor('meio') : 0;
    const hover = org ? this.wPairar.at(t) : Math.sin(W_PAIRAR * t);
    // A aparecer, desce com easing (abranda ao chegar).
    const arrive = 1 - presence;
    const x = layout.px(c.x ?? -0.2) + v.camX * pf;
    const y = layout.py(c.y ?? -0.1) - (org ? arrive * arrive : arrive) * h * 0.25 + hover * h * 0.025 + v.camY * pf;
    const flip = !!c.espelhar;

    const flap = org ? this.wAsas.at(t) : Math.sin(W_ASAS * t);
    // A asa de trás segue a da frente com atraso (follow-through).
    const flapLag = org && v.is('seguimento') ? this.wAsas.at(t - 0.25) : flap;
    this.pose.asa_frente.rot = -0.14 * flap;
    this.pose.asa_tras.rot = -0.1 * flapLag;
    this.pose.braco.rot = 0.06 * (org ? this.wBraco.at(t) : Math.sin(W_BRACO * t));
    this.pose.cabeca.rot = 0.03 * (org ? this.wCabeca.at(t) : Math.sin(W_BRACO * t + 1));
    this.pose._corpo.sy = v.is('respiracao')
      ? 1 + Number(v.p('respiracao').amplitude ?? 0.012) * (0.5 + 0.5 * this.wRespira.at(t))
      : 1;

    const I = presence * Number(this.glowCfg.brilho ?? 0.6);
    if (I > 0.002) {
      const R = h * Number(this.glowCfg.raio ?? 0.9);
      const gy = y - h * 0.5;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, I);
      ctx.drawImage(this.glow, x - R, gy - R, R * 2, R * 2);
      if (v.is('brilhoLargo')) {
        const bl = v.p('brilhoLargo');
        const RW = R * Number(bl.raio ?? 2.4) * 0.7;
        ctx.globalAlpha = Math.min(1, I * Number(bl.intensidade ?? 0.35) * 0.6);
        ctx.drawImage(this.glow, x - RW, gy - RW, RW * 2, RW * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // Caixa à volta do anjo (asas incluídas), em píxeis.
    this.buffer.draw(ctx, this.fig, this.style, x, y, h, flip, this.pose, presence, h * 1.3, h * 1.25);
  }
}
