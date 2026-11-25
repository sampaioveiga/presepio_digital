// Estrela cadente (evento "estrelaCadente"): um risco luminoso rápido na
// parte alta do céu, sempre longe da casota. O rasto é um sprite feito uma
// vez; em cada frame só se roda e estica.

import { clamp, makeCanvas, rgba } from '../core/math.js';

export class ShootingStar {
  constructor(events) {
    this.ev = events.get('estrelaCadente');
  }

  setTheme(theme) {
    const c = (theme.estrelaCadente || {});
    this.bright = Number(c.brilho ?? 0.9);
    this.thickness = Number(c.espessura ?? 1.5);
    const cor = c.cor || '#ffffff';
    // Rasto horizontal: transparente à esquerda, cabeça brilhante à direita.
    const w = 256, h = 16;
    const cv = makeCanvas(w, h);
    const g = cv.getContext('2d');
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, rgba(cor, 0));
    grad.addColorStop(0.5, rgba(cor, 0.25));
    grad.addColorStop(0.85, rgba(cor, 0.8));
    grad.addColorStop(1, rgba(cor, 1));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w - h / 2, h / 2 - 2.5);
    g.arc(w - h / 2, h / 2, 2.5, -Math.PI / 2, Math.PI / 2);
    g.closePath();
    g.fill();
    this.sprite = cv;
  }

  draw(ctx, t, skyVisible, layout) {
    const k = this.ev.at(t);
    if (k < 0 || skyVisible < 0.2) return;
    const { W } = layout;
    // Zona do céu acima da casota (com folga).
    const top = layout.H * 0.04;
    const bottom = Math.min(layout.cy - layout.ch * 0.15, layout.horizonY * 0.55);
    if (bottom - top < 20) return;

    // Lado do céu: à esquerda ou à direita da casota (o que tiver mais espaço
    // pesa mais), a descer para fora da casota.
    const leftSpace = layout.cx;
    const rightSpace = W - (layout.cx + layout.cw);
    const goLeftSide = this.ev.r1 * (leftSpace + rightSpace) < leftSpace;
    const len = W * (0.14 + 0.08 * this.ev.r2);
    const ang = (0.25 + 0.3 * this.ev.r3) * (goLeftSide ? -1 : 1); // rad abaixo da horizontal
    const dirX = goLeftSide ? -1 : 1;
    const sx = goLeftSide
      ? layout.cx * (0.55 + 0.4 * this.ev.r2)
      : layout.cx + layout.cw + rightSpace * (0.05 + 0.4 * this.ev.r2);
    const sy = top + (bottom - top) * this.ev.r3 * 0.7;

    // Posição da cabeça ao longo do percurso, brilho a subir e a descer.
    const travel = len * 1.2 * k;
    const hx = sx + dirX * Math.cos(Math.abs(ang)) * travel;
    const hy = sy + Math.sin(Math.abs(ang)) * travel;
    const a = clamp(Math.sin(Math.PI * k) * 1.4, 0, 1) * this.bright * skyVisible;
    const tail = len * (0.4 + 0.6 * Math.min(1, k * 3));
    const thick = (layout.H / 720) * Number(this.thickness);

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a;
    const dx = hx - sx, dy = hy - sy;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    // Transformação: eixo x do sprite ao longo do movimento, a terminar na cabeça.
    ctx.setTransform(ux * tail / 256, uy * tail / 256, -uy * thick, ux * thick, hx - ux * tail, hy - uy * tail);
    ctx.drawImage(this.sprite, 0, -8);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
