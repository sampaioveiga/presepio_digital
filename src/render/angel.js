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
  constructor(scene, vida, seed, cycleSeconds, narrative, events = null) {
    this.nar = narrative;
    this.roofCfg = scene.anjoTelhado || {};
    this.evRoof = events && this.roofCfg.ativo !== false ? events.get('anjoTelhado') : null;
    this.roofBuffer = new FadeBuffer();
    this.roofPose = { _corpo: { rot: 0, dx: 0, dy: 0, sy: 1 }, asa_frente: { rot: 0, dx: 0, dy: 0, sy: 1 }, asa_tras: { rot: 0, dx: 0, dy: 0, sy: 1 }, braco: { rot: 0, dx: 0, dy: 0, sy: 1 }, cabeca: { rot: 0, dx: 0, dy: 0, sy: 1 } };
    this.roofX = 0;
    this.roofY = 0;
    this.roofOn = false;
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
    // Coro (Fase 3): anjos mais pequenos que se juntam durante a anunciação.
    this.choir = (this.cfg.coro || []).map((c, i) => ({
      dx: Number(c.dx ?? 0),
      dy: Number(c.dy ?? 0),
      scale: Number(c.escala ?? 0.7),
      delay: Number(c.atrasoSeg ?? 4 * (i + 1)),
      flip: !!c.espelhar,
      buffer: new FadeBuffer(),
      wAsas: new Wobble(seed + 620 + i * 7, 3.6 + 0.5 * i, cycleSeconds, { warp: 0.8, ampMod: 0.2 }),
      wPairar: new Wobble(seed + 621 + i * 7, 6.5 + i, cycleSeconds, o),
      pose: { _corpo: r(), asa_frente: r(), asa_tras: r(), braco: r(), cabeca: r() },
    }));
  }

  // Presença de cada anjo do coro: junta-se na ação, sai na saída.
  _choirPresence(c, t) {
    const m = this.nar && this.nar.get('anunciacao');
    if (!m) return 0;
    const a = m.actStart + c.delay;
    if (t < a) return 0;
    const k = Math.min(1, (t - a) / 5);
    let v = k * k * (3 - 2 * k);
    if (t >= m.actEnd) {
      const o = Math.min(1, (t - m.actEnd) / Math.max(1, m.sai * 0.8));
      v *= 1 - o * o * (3 - 2 * o);
    }
    return t >= m.end ? 0 : v;
  }

  // Explosão suave de luz quando o anjo aparece (sobe e desce devagar).
  _burst(t) {
    const m = this.nar && this.nar.get('anunciacao');
    if (!m || t < m.start || t > m.actStart + 8) return 0;
    const k = (t - m.start) / (m.ent + 8);
    return Math.sin(Math.PI * Math.min(1, Math.max(0, k))) ** 2;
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

  // Anjinho no telhado (evento 'anjoTelhado'): pousa na cumeeira, acena e
  // volta a esvanecer. Pequeno e discreto (menos luz do que o anjo principal).
  drawRoof(ctx, t, layout) {
    this.roofOn = false;
    if (!this.evRoof) return;
    const k = this.evRoof.at(t);
    if (k < 0) return;
    const c = this.roofCfg;
    const pres = Math.min(1, k / 0.18, (1 - k) / 0.18);
    const e = pres * pres * (3 - 2 * pres);
    if (e <= 0.002) return;
    const h = layout.size(c.altura ?? 0.16);
    const sg = this.evRoof.r1 < 0.5 ? -1 : 1; // de que lado da cumeeira
    const x = layout.roofX + sg * layout.cw * Number(c.dx ?? 0.1);
    const y = layout.roofY + layout.ch * Number(c.dy ?? 0.03) + (1 - e) * h * 0.2;
    this.roofX = x;
    this.roofY = y - h * 0.7;
    this.roofOn = e > 0.3;
    const P = this.roofPose;
    const flap = Math.sin(t * 3.1);
    P.asa_frente.rot = -0.12 * flap;
    P.asa_tras.rot = -0.08 * Math.sin(t * 3.1 - 0.5);
    // Acena (a meio do evento) e acena com a cabeça.
    const wave = Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 0.25) / 0.5)));
    P.braco.rot = -0.8 * wave + 0.25 * wave * Math.sin(t * 5.5);
    P.cabeca.rot = 0.06 * Math.sin(t * 1.3) + 0.05 * wave;
    P._corpo.sy = 1;
    const I = e * Number(this.glowCfg.brilho ?? 0.6) * Number(c.brilho ?? 0.45);
    if (I > 0.002) {
      const R = h * 0.9;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, I);
      ctx.drawImage(this.glow, x - R, y - h * 0.5 - R, R * 2, R * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    this.roofBuffer.draw(ctx, this.fig, this.style, x, y, h, sg > 0, P, e * Number(c.opacidade ?? 0.9), h * 1.3, h * 1.25);
  }

  draw(ctx, t, presence, layout) {
    this.focusOn = false;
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
    // Posição do anjo (as personagens da casota olham para ele).
    this.focusX = x;
    this.focusY = y - h * 0.75;
    this.focusOn = presence > 0.3;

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

    // Explosão suave de luz (larga, sem flash).
    const burst = this._burst(t) * Number(this.cfg.explosao ?? 0.55);
    if (burst > 0.003) {
      const RB = h * (1.6 + 1.2 * burst);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, burst);
      ctx.drawImage(this.glow, x - RB, y - h * 0.5 - RB, RB * 2, RB * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // Coro, por trás do anjo principal.
    for (const c of this.choir) {
      const pr = this._choirPresence(c, t);
      if (pr <= 0.002) continue;
      const ch = h * c.scale;
      const cx = x + c.dx * h;
      const cy = y + c.dy * h + (org ? c.wPairar.at(t) : 0) * ch * 0.03;
      const fl = org ? c.wAsas.at(t) : Math.sin(W_ASAS * t + c.delay);
      c.pose.asa_frente.rot = -0.14 * fl;
      c.pose.asa_tras.rot = -0.1 * fl;
      c.pose.braco.rot = 0.4 + 0.05 * fl; // braço mais baixo (a cantar)
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, pr * I * 0.7);
      const RC = ch * Number(this.glowCfg.raio ?? 0.9);
      ctx.drawImage(this.glow, cx - RC, cy - ch * 0.5 - RC, RC * 2, RC * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      c.buffer.draw(ctx, this.fig, this.style, cx, cy, ch, c.flip, c.pose, pr, ch * 1.3, ch * 1.25);
    }

    // Caixa à volta do anjo (asas incluídas), em píxeis.
    this.buffer.draw(ctx, this.fig, this.style, x, y, h, flip, this.pose, presence, h * 1.3, h * 1.25);
  }
}
