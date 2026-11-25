// Estrela de Belém: halo, raios (com o raio longo a apontar para a casota)
// e núcleo. Intensidade vem da pista "estrelaBelem" da linha do tempo.

import { glowSprite, loopFrequency } from '../core/math.js';

const W_PULSE = loopFrequency(6); // pulsação lenta, divide a hora

// Raios em unidades do núcleo (1 = tamanho configurado).
// [ângulo em graus (0 = para cima, sentido horário), comprimento, largura]
const RAYS = [
  [0, 1.15, 0.13],
  [90, 1.15, 0.13],
  [180, 2.6, 0.15], // raio longo, para baixo
  [270, 1.15, 0.13],
  [45, 0.6, 0.09],
  [135, 0.6, 0.09],
  [225, 0.6, 0.09],
  [315, 0.6, 0.09],
];

function buildRays() {
  const p = new Path2D();
  for (const [deg, len, w] of RAYS) {
    const a = (deg * Math.PI) / 180;
    const dx = Math.sin(a), dy = -Math.cos(a);
    const nx = -dy, ny = dx;
    p.moveTo(nx * w, ny * w);
    p.lineTo(dx * len, dy * len);
    p.lineTo(-nx * w, -ny * w);
    p.lineTo(-dx * w, -dy * w);
    p.closePath();
  }
  return p;
}

export class BethlehemStar {
  constructor(scene) {
    this.cfg = scene.estrelaBelem || {};
    this.rays = buildRays();
    this.theme = null;
  }

  setTheme(theme) {
    const t = (this.theme = theme.estrelaBelem || {});
    this.halo = glowSprite(256, t.corHalo || '#ffd27a', [
      [0, 0.9],
      [0.1, 0.55],
      [0.35, 0.18],
      [0.7, 0.04],
      [1, 0],
    ]);
    this.core = glowSprite(128, t.cor || '#ffffff', [
      [0, 1],
      [0.2, 1],
      [0.45, 0.5],
      [1, 0],
    ]);
  }

  draw(ctx, t, intensity, layout) {
    const th = this.theme;
    const I = Math.max(0, intensity * Number(th.brilho ?? 1));
    if (I <= 0.001) return;
    const x = layout.px(this.cfg.x ?? 0.5);
    const y = layout.py(this.cfg.y ?? -0.6);
    const pulse = 1 + 0.07 * Math.sin(W_PULSE * t);
    const s = layout.size(this.cfg.tamanho ?? 0.09) * (0.7 + 0.3 * Math.min(I, 1)) * pulse;

    ctx.globalCompositeOperation = 'lighter';

    const R = s * Number(th.raioHalo ?? 3);
    ctx.globalAlpha = Math.min(1, I * 0.85);
    ctx.drawImage(this.halo, x - R, y - R, R * 2, R * 2);

    ctx.globalAlpha = Math.min(1, 0.35 + 0.65 * I);
    ctx.fillStyle = th.cor || '#ffffff';
    ctx.setTransform(s, 0, 0, s, x, y);
    ctx.fill(this.rays);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const c = s * 0.9;
    ctx.globalAlpha = 1;
    ctx.drawImage(this.core, x - c, y - c, c * 2, c * 2);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
