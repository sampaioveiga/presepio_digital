// Colinas ao fundo, à esquerda (Fase 3): silhueta baixa e esbatida onde os
// pastores dormem antes da anunciação e para onde voltam no fim. Nunca
// tocam na casota. Desenhadas num canvas fora do ecrã, refeito só quando a
// casota ou o tema mudam. surfaceY(x) dá a altura do chão nas colinas.

import { clamp, makeCanvas, mulberry32 } from '../core/math.js';

const STEP = 4; // resolução da linha das colinas (px)

export class Hills {
  constructor(scene, vida, seed) {
    this.cfg = scene.colinas || {};
    this.vida = vida;
    this.seed = seed | 0;
    this.canvas = null;
    this._for = -1;
    this._theme = null;
    this.ys = new Float32Array(0); // y da superfície por coluna (STEP px)
    this.x1 = 0;
    this.offX = 0;
  }

  setTheme(theme) {
    this._theme = theme.colinas || {};
    this._for = -1;
  }

  _build(layout) {
    const W = layout.W, H = layout.H;
    const c = this.cfg;
    const margin = layout.cw * Number(c.margemCasota ?? 0.05);
    const x1 = Math.max(0, layout.cx - margin); // nunca passa da casota
    const base = layout.horizonY;
    const hMax = layout.ch * Number(c.altura ?? 0.26);
    const rnd = mulberry32(this.seed * 13 + 5);
    const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
    const n = Math.ceil(x1 / STEP) + 2;
    const ys = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i * STEP;
      const u = x1 > 0 ? x / x1 : 1; // 0 à esquerda, 1 junto à casota
      // Duas ondulações largas + uma pequena; desce até ao horizonte junto à casota.
      const shape = 0.55 + 0.3 * Math.sin(u * 3.1 + ph[0]) + 0.15 * Math.sin(u * 7.3 + ph[1]) + 0.05 * Math.sin(u * 17 + ph[2]);
      const taper = clamp((1 - u) / 0.35, 0, 1); // desce suave nos últimos 35 %
      const tt = taper * taper * (3 - 2 * taper);
      ys[i] = base - hMax * clamp(shape, 0.15, 1) * tt;
    }
    this.ys = ys;
    this.x1 = x1;

    if (!this.canvas || this.canvas.width !== W || this.canvas.height !== H) this.canvas = makeCanvas(W, H);
    const g = this.canvas.getContext('2d');
    g.clearRect(0, 0, W, H);
    const th = this._theme || {};
    const top = base - hMax;
    const grad = g.createLinearGradient(0, top, 0, base);
    grad.addColorStop(0, th.corTopo || '#141a2b');
    grad.addColorStop(1, th.cor || '#0a0d16');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, base + 2);
    for (let i = 0; i < n; i++) g.lineTo(Math.min(i * STEP, x1), ys[i]);
    g.lineTo(x1, base + 2);
    g.closePath();
    g.fill();
    // Crista com um brilho ténue (luar).
    const k = Number(th.brilhoCrista ?? 0.35);
    if (k > 0) {
      g.strokeStyle = th.corCrista || '#3a4a70';
      g.globalAlpha = k;
      g.lineWidth = Math.max(1.5, H / 360);
      g.filter = 'blur(1.5px)';
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const x = Math.min(i * STEP, x1);
        if (i === 0) g.moveTo(x, ys[i]);
        else g.lineTo(x, ys[i]);
      }
      g.stroke();
      g.filter = 'none';
      g.globalAlpha = 1;
    }
    this._for = layout.version;
  }

  // y (px) do chão das colinas em x (px); o horizonte fora delas.
  surfaceY(x, layout) {
    if (this.cfg.ativo === false || this._for !== layout.version) return layout.horizonY;
    const xx = x - this.offX;
    if (xx < 0 || xx >= this.x1) return layout.horizonY;
    const i = Math.floor(xx / STEP);
    const f = xx / STEP - i;
    const a = this.ys[i], b = this.ys[Math.min(i + 1, this.ys.length - 1)];
    return a + (b - a) * f;
  }

  draw(ctx, layout) {
    if (this.cfg.ativo === false) return;
    if (this._for !== layout.version) this._build(layout);
    const v = this.vida;
    const f = v && v.is('parallax') ? v.planeFactor('longe') : 0;
    this.offX = v ? v.camX * f : 0;
    ctx.drawImage(this.canvas, this.offX, 0);
  }
}
