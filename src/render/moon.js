// Lua (config/ceu.json → lua): nasce em fade de um lado, faz um arco lento
// e põe-se do outro. Na emenda do ciclo está invisível, por isso não salta.
// Discreta: halo suave, pouca luz, e escurece ao passar perto da Estrela de
// Belém. Sprites (disco com a fase e halo) feitos ao mudar de tema.

import { clamp, glowSprite, lerp, makeCanvas, rgba } from '../core/math.js';

const DISC = 128;

export class Moon {
  constructor(ceu, vida) {
    this.cfg = (ceu && ceu.lua) || {};
    this.vida = vida;
    this.x = -1e4; // posição atual (para as nuvens e a luz)
    this.y = -1e4;
    this.light = 0; // 0..1, quanto ilumina neste momento
    this.r = 0;
  }

  setTheme(theme) {
    const t = theme.lua || {};
    this.bright = Number(t.brilho ?? 0.7);
    this.halo = glowSprite(256, t.corHalo || '#b9c8e8', [
      [0, 0.55],
      [0.15, 0.3],
      [0.45, 0.07],
      [1, 0],
    ]);
    this.disc = moonDisc(t.cor || '#e9ecf2', t.corSombra || '#20283a', this.cfg.fase || 'crescente', Number(this.cfg.iluminada ?? 0.35));
  }

  // Calcula a posição e a presença (chamado uma vez por frame, antes das nuvens).
  update(t, layout, star) {
    const c = this.cfg;
    this.light = 0;
    if (c.ativo === false) return;
    const m = t / 60;
    const a = Number(c.inicioMin ?? 0.4), b = Number(c.fimMin ?? 14.4);
    const fade = Math.max(0.01, Number(c.fadeMin ?? 0.8));
    if (m <= a || m >= b) return;
    const u = (m - a) / (b - a);
    const arc = c.arco || {};
    const W = layout.W, H = layout.H;
    this.x = lerp(Number(arc.xInicio ?? 0.04), Number(arc.xFim ?? 0.96), u) * W;
    const yLow = Number(arc.yBaixo ?? 0.42), yHigh = Number(arc.yAlto ?? 0.08);
    this.y = lerp(yLow, yHigh, Math.sin(Math.PI * u)) * H;
    this.r = Number(c.tamanho ?? 0.035) * H;
    let k = clamp(Math.min(m - a, b - m) / fade, 0, 1);
    k = k * k * (3 - 2 * k);
    // Não competir com a Estrela de Belém.
    if (star && star.r > 0) {
      const d = Math.hypot(this.x - star.x, this.y - star.y) / (star.r * 6 + this.r * 4);
      k *= 1 - Number(c.atenuarPertoEstrela ?? 0.6) * clamp(1 - d, 0, 1);
    }
    // Abaixo do horizonte/casota não aparece.
    if (this.y + this.r > layout.horizonY) k = 0;
    this.light = k;
  }

  draw(ctx, layout) {
    if (this.light <= 0.002) return;
    const v = this.vida;
    const f = v && v.is('parallax') ? v.planeFactor('ceu') : 0;
    const x = this.x + (v ? v.camX * f : 0);
    const y = this.y + (v ? v.camY * f : 0);
    const I = this.light * this.bright;
    ctx.globalCompositeOperation = 'lighter';
    const R = this.r * 7;
    ctx.globalAlpha = Math.min(1, I * 0.6);
    ctx.drawImage(this.halo, x - R, y - R, R * 2, R * 2);
    ctx.globalAlpha = Math.min(1, I);
    const D = this.r * 2 * (DISC / (DISC - 8));
    ctx.drawImage(this.disc, x - D / 2, y - D / 2, D, D);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

// Disco da lua com a fase: parte iluminada clara, parte escura quase
// invisível (luz cinzenta da Terra), bordo suave.
function moonDisc(hexLit, hexDark, fase, lit) {
  const c = makeCanvas(DISC, DISC);
  const g = c.getContext('2d');
  const h = DISC / 2, r = h - 4;
  // Luz cinzenta (muito ténue) no disco todo.
  g.fillStyle = rgba(hexDark, 0.5);
  g.beginPath();
  g.arc(h, h, r, 0, Math.PI * 2);
  g.fill();
  // Parte iluminada.
  const lc = makeCanvas(DISC, DISC);
  const l = lc.getContext('2d');
  const grad = l.createRadialGradient(h - r * 0.3, h - r * 0.3, r * 0.1, h, h, r);
  grad.addColorStop(0, rgba(hexLit, 1));
  grad.addColorStop(1, rgba(hexLit, 0.82));
  l.fillStyle = grad;
  l.beginPath();
  l.arc(h, h, r, 0, Math.PI * 2);
  l.fill();
  if (fase !== 'cheia') {
    // Tira um círculo deslocado: sobra um crescente.
    const k = clamp(lit, 0.05, 0.95);
    const off = r * 2 * k * (fase === 'minguante' ? 1 : -1);
    l.globalCompositeOperation = 'destination-out';
    l.filter = 'blur(1.5px)';
    l.beginPath();
    l.arc(h + off, h - r * 0.08, r * 1.02, 0, Math.PI * 2);
    l.fill();
    l.filter = 'none';
    l.globalCompositeOperation = 'source-over';
  }
  g.drawImage(lc, 0, 0);
  return c;
}
