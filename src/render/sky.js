// Camada do céu: fundo (sólido ou degradê), chão e estrelas a cintilar.
// As estrelas são geradas uma vez com a semente; o brilho de cada uma é uma
// função pura do tempo do ciclo, com períodos que dividem a hora exatamente.

import { TAU, clamp, glowSprite, loopFrequency, makeCanvas, mulberry32 } from '../core/math.js';
import { Noise } from '../core/noise.js';

const SPRITE = 64;

export class Sky {
  constructor(W, H, scene, seed, cycleSeconds, vida) {
    this.vida = vida;
    this.W = W;
    this.H = H;
    this.cfg = scene.estrelas || {};
    this.theme = null;
    this.bg = null;
    this.sprite = null;
    this._builtFor = -1;
    this.stars = this._makeStars(seed, cycleSeconds);
  }

  _makeStars(seed, cycle) {
    const c = this.cfg;
    const rnd = mulberry32(seed);
    const n = Math.max(0, Math.floor(c.quantidade ?? 250));
    const rMin = c.raioMin ?? 0.6;
    const rMax = c.raioMax ?? 2.4;
    const pMin = c.periodoMinSeg ?? 2.5;
    const pMax = c.periodoMaxSeg ?? 9;
    const scale = this.H / 720;
    const stars = [];
    for (let i = 0; i < n; i++) {
      const sizeK = Math.pow(rnd(), 3); // muitas pequenas, poucas grandes
      stars.push({
        x: rnd() * this.W,
        y: rnd() * this.H,
        r: (rMin + (rMax - rMin) * sizeK) * scale,
        base: 0.45 + 0.55 * Math.max(sizeK, rnd() * 0.6),
        w1: loopFrequency(pMin + (pMax - pMin) * rnd(), cycle),
        w2: loopFrequency(pMin * 0.5 + (pMax - pMin) * 0.5 * rnd(), cycle),
        p1: rnd() * TAU,
        p2: rnd() * TAU,
        rank: rnd(), // ordem de aparecimento
        sizeK,
        // Cintilação orgânica (fase 1): ruído com período próprio.
        noise: new Noise(seed * 31 + i, pMin + (pMax - pMin) * rnd(), cycle, 2),
        strong: false,
      });
    }
    // As maiores estrelas ganham um halo largo (fase 1).
    const nStrong = Math.max(0, Math.floor(this.vida?.p('brilhoLargo').estrelasFortes ?? 16));
    [...stars].sort((a, b) => b.sizeK - a.sizeK).slice(0, nStrong).forEach((s) => (s.strong = true));
    return stars;
  }

  setTheme(theme) {
    this.theme = theme;
    this._builtFor = -1;
    const st = theme.estrelas || {};
    this.sprite = glowSprite(SPRITE, st.cor || '#ffffff', [
      [0, 1],
      [0.12, 0.95],
      [0.3, 0.35],
      [0.6, 0.08],
      [1, 0],
    ]);
    this.wide = glowSprite(SPRITE, st.cor || '#ffffff', [
      [0, 0.35],
      [0.25, 0.12],
      [0.6, 0.03],
      [1, 0],
    ]);
  }

  // Fundo pré-desenhado: refeito só quando o tema ou a casota mudam.
  _buildBackground(layout) {
    const { W, H } = this;
    if (!this.bg) this.bg = makeCanvas(W, H);
    const g = this.bg.getContext('2d');
    const ceu = this.theme.ceu || {};
    const horizon = clamp(layout.horizonY, 1, H);

    if (ceu.tipo === 'degrade' && Array.isArray(ceu.cores)) {
      const grad = g.createLinearGradient(0, 0, 0, horizon);
      for (const [pos, cor] of ceu.cores) grad.addColorStop(clamp(pos, 0, 1), cor);
      g.fillStyle = grad;
    } else {
      g.fillStyle = ceu.cor || '#000000';
    }
    g.fillRect(0, 0, W, horizon);
    g.fillStyle = (this.theme.chao && this.theme.chao.cor) || '#000000';
    g.fillRect(0, horizon, W, H - horizon);
    this._builtFor = layout.version;
  }

  drawBackground(ctx, layout) {
    if (this._builtFor !== layout.version) this._buildBackground(layout);
    ctx.drawImage(this.bg, 0, 0);
  }

  drawStars(ctx, t, visible, layout) {
    const st = this.theme.estrelas || {};
    const bright = Number(st.brilho ?? 1);
    const tw = clamp(Number(st.cintilacao ?? 0.45), 0, 1);
    const fadeH = clamp(Number(st.desvanecerHorizonte ?? 0), 0, 1);
    const horizon = layout.horizonY;
    const margin = (this.cfg.margemCasota ?? 0.05) * layout.cw;
    const mx0 = layout.cx - margin;
    const mx1 = layout.cx + layout.cw + margin;
    const my0 = layout.cy - margin;
    const sprite = this.sprite;
    const vida = this.vida;
    const organic = vida && vida.is('variacao');
    const wideOn = vida && vida.is('brilhoLargo');
    const wideK = wideOn ? Number(vida.p('brilhoLargo').intensidade ?? 0.35) : 0;
    const wideR = wideOn ? Number(vida.p('brilhoLargo').raio ?? 2.4) : 0;
    // Parallax: o céu é o plano mais afastado.
    const f = vida ? vida.planeFactor('ceu') : 0;
    const ox = vida ? vida.camX * f : 0;
    const oy = vida ? vida.camY * f : 0;

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const x = s.x + ox;
      const y = s.y + oy;
      if (y >= horizon - s.r * 2) continue;
      if (x > mx0 && x < mx1 && y > my0) continue; // sobre a casota
      // Aparecimento gradual: cada estrela tem a sua vez (rank).
      const appear = clamp((visible - s.rank) / 0.06, 0, 1);
      if (appear <= 0) continue;
      const osc = organic
        ? clamp(s.noise.at(t) * 1.6, -1, 1)
        : 0.6 * Math.sin(s.w1 * t + s.p1) + 0.4 * Math.sin(s.w2 * t + s.p2); // -1..1
      let a = s.base * (1 - tw * (0.5 - 0.5 * osc)) * appear * bright;
      if (fadeH > 0) {
        const k = y / horizon;
        a *= 1 - fadeH * k * k * k;
      }
      if (a <= 0.01) continue;
      const d = s.r * 4;
      ctx.globalAlpha = a > 1 ? 1 : a;
      ctx.drawImage(sprite, x - d / 2, y - d / 2, d, d);
      if (wideOn && s.strong) {
        const D = d * wideR * 1.6;
        ctx.globalAlpha = Math.min(1, a * wideK);
        ctx.drawImage(this.wide, x - D / 2, y - D / 2, D, D);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
