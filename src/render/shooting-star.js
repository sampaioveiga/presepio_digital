// Estrelas cadentes (config/ceu.json → estrelasCadentes, chuva):
//   - avulsas: evento "estrelaCadente" (frequência em eventos.json), com
//     comprimento, ângulo, velocidade e brilho variáveis;
//   - chuva de estrelas: uma vez por ciclo, várias em sequência, todas a
//     partir da mesma zona do céu (radiante).
// Brilham mais no início e o rasto desvanece. Nunca passam pela casota nem
// pela Estrela de Belém: se o percurso as cruzar, mudam de sentido; se ainda
// assim cruzar, essa não aparece. Tudo é função do tempo (semente).

import { clamp, hash01, lerp, makeCanvas, rgba } from '../core/math.js';

const SPRITE_W = 256, SPRITE_H = 16;

export class ShootingStar {
  constructor(events, ceu, seed, cycleSeconds) {
    this.ev = events.get('estrelaCadente');
    this.cfg = (ceu && ceu.estrelasCadentes) || {};
    this.rain = (ceu && ceu.chuva) || {};
    this.seed = seed | 0;
    this.cycle = cycleSeconds;
    // Meteoro em uso (reutilizado; não aloca por frame).
    this.m = { sx: 0, sy: 0, ux: 0, uy: 0, len: 0, travel: 0, bright: 1 };
  }

  setTheme(theme) {
    const c = theme.estrelaCadente || {};
    this.bright = Number(c.brilho ?? this.cfg.brilho ?? 0.9);
    this.thickness = Number(c.espessura ?? this.cfg.espessura ?? 1.5);
    const cor = c.cor || '#ffffff';
    const cv = makeCanvas(SPRITE_W, SPRITE_H);
    const g = cv.getContext('2d');
    const grad = g.createLinearGradient(0, 0, SPRITE_W, 0);
    grad.addColorStop(0, rgba(cor, 0));
    grad.addColorStop(0.5, rgba(cor, 0.25));
    grad.addColorStop(0.85, rgba(cor, 0.8));
    grad.addColorStop(1, rgba(cor, 1));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, SPRITE_H / 2);
    g.lineTo(SPRITE_W - SPRITE_H / 2, SPRITE_H / 2 - 2.5);
    g.arc(SPRITE_W - SPRITE_H / 2, SPRITE_H / 2, 2.5, -Math.PI / 2, Math.PI / 2);
    g.closePath();
    g.fill();
    this.sprite = cv;
  }

  // Prepara um meteoro a partir de parâmetros 0..1 (a, b, c, d, e).
  // radiant < 0 = avulsa; senão, chuva (0..1 escolhe o lado do radiante).
  // Devolve false se não houver céu livre ou o percurso não evitar
  // casota/estrela.
  _plan(layout, star, a, b, c, d, e, radiant) {
    const W = layout.W;
    const cfg = this.cfg;
    const top = layout.H * 0.04;
    const bottom = Math.min(layout.cy - layout.ch * 0.15, layout.horizonY * 0.55);
    if (bottom - top < 20) return false;
    const l = cfg.comprimento || [0.1, 0.22];
    const g = cfg.angulo || [12, 38];
    const m = this.m;
    m.len = W * lerp(l[0], l[1], b);
    const ang = (lerp(g[0], g[1], c) * Math.PI) / 180;
    let goLeft;
    if (radiant >= 0) {
      goLeft = radiant < 0.5;
      const rx = goLeft ? W * 0.9 : W * 0.1;
      m.sx = rx + (a - 0.5) * W * 0.3;
      m.sy = top + (bottom - top) * (0.1 + 0.5 * d);
    } else {
      const leftSpace = layout.cx;
      const rightSpace = W - (layout.cx + layout.cw);
      goLeft = a * (leftSpace + rightSpace) < leftSpace;
      m.sx = goLeft ? layout.cx * (0.55 + 0.4 * b) : layout.cx + layout.cw + rightSpace * (0.05 + 0.4 * b);
      m.sy = top + (bottom - top) * d * 0.7;
    }
    m.travel = m.len * 1.25;
    m.bright = 0.7 + 0.3 * e;
    for (let tryN = 0; tryN < 2; tryN++) {
      m.ux = (goLeft ? -1 : 1) * Math.cos(ang);
      m.uy = Math.sin(ang);
      if (!this._crosses(layout, star)) return true;
      goLeft = !goLeft; // tenta o outro sentido
    }
    return false;
  }

  // O percurso (com o rasto) passa pela casota ou junto à Estrela de Belém?
  _crosses(layout, star) {
    const m = this.m;
    const mg = layout.cw * 0.08;
    const x0 = layout.cx - mg, x1 = layout.cx + layout.cw + mg, y0 = layout.cy - mg;
    const sr = star ? star.r * 3.5 : 0;
    for (let i = -4; i <= 8; i++) {
      const k = i / 8; // inclui o rasto atrás do ponto de partida
      const px = m.sx + m.ux * m.travel * k;
      const py = m.sy + m.uy * m.travel * k;
      if (px > x0 && px < x1 && py > y0) return true;
      if (sr > 0) {
        const dx = px - star.x, dy = py - star.y;
        if (dx * dx + dy * dy < sr * sr) return true;
      }
    }
    return false;
  }

  _drawMeteor(ctx, k, layout, skyVisible) {
    const m = this.m;
    // Rápida ao início e a abrandar ligeiramente; brilho forte no início.
    const prog = 1 - (1 - k) * (1 - k) * 0.6 - 0.4 * (1 - k);
    const travel = m.travel * clamp(prog, 0, 1);
    const hx = m.sx + m.ux * travel;
    const hy = m.sy + m.uy * travel;
    const a = clamp(Math.min(1, k * 10) * Math.pow(1 - k, 0.7), 0, 1) * this.bright * m.bright * Math.min(1, skyVisible);
    if (a <= 0.01) return;
    // Posição do meteoro (as personagens da casota olham para ele).
    this.focusX = hx;
    this.focusY = hy;
    this.focusOn = true;
    const tail = m.len * (0.35 + 0.65 * Math.min(1, k * 3));
    const thick = (layout.H / 720) * this.thickness;
    ctx.globalAlpha = a;
    ctx.setTransform((m.ux * tail) / SPRITE_W, (m.uy * tail) / SPRITE_W, -m.uy * thick, m.ux * thick, hx - m.ux * tail, hy - m.uy * tail);
    ctx.drawImage(this.sprite, 0, -SPRITE_H / 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  draw(ctx, t, skyVisible, layout, star) {
    this.focusOn = false;
    if (skyVisible < 0.2) return;
    ctx.globalCompositeOperation = 'lighter';
    const dr = this.cfg.duracaoSeg || [0.8, 1.6];

    // Avulsas.
    if (this.cfg.ativo !== false) {
      const k = this.ev.at(t);
      if (k >= 0) {
        const ev = this.ev;
        const e = hash01(this.seed + 77, Math.floor(ev.r1 * 1e6));
        // O evento dura o máximo configurado; cada meteoro usa parte (velocidade variável).
        const frac = lerp(dr[0], dr[1], ev.r2) / Math.max(dr[1], 0.1);
        const kk = k / frac;
        if (kk < 1 && this._plan(layout, star, ev.r1, ev.r2, ev.r3, e, 1 - e, -1)) this._drawMeteor(ctx, kk, layout, skyVisible);
      }
    }

    // Chuva de estrelas.
    const R = this.rain;
    if (R.ativo !== false && R.minuto !== undefined) {
      const t0 = Number(R.minuto) * 60;
      const D = Number(R.duracaoSeg ?? 30);
      const rel = (((t - t0) % this.cycle) + this.cycle) % this.cycle;
      if (rel < D + dr[1]) {
        const n = Math.max(1, Math.floor(R.quantidade ?? 12));
        const radiant = hash01(this.seed + 500, 1);
        for (let i = 0; i < n; i++) {
          const s = this.seed + 510 + i * 7;
          const start = (D * (i + 0.8 * hash01(s, 1))) / n;
          const k = (rel - start) / lerp(dr[0], dr[1], hash01(s, 2));
          if (k < 0 || k >= 1) continue;
          if (this._plan(layout, star, hash01(s, 3), hash01(s, 4), hash01(s, 5), hash01(s, 6), hash01(s, 7), radiant)) {
            this._drawMeteor(ctx, k, layout, skyVisible);
          }
        }
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
