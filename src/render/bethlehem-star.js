// Estrela de Belém: halo, raios (com o raio longo a apontar para a casota)
// e núcleo. Intensidade vem da pista "estrelaBelem" da linha do tempo.

import { glowSprite, loopFrequency } from '../core/math.js';
import { Noise } from '../core/noise.js';

// Frequências (rad/s) com períodos que dividem o ciclo; calculadas no
// construtor, porque dependem da duração do ciclo (timeline.json).
let W_PULSE = 0;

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
  constructor(scene, vida, seed, cycleSeconds) {
    W_PULSE = loopFrequency(6, cycleSeconds);
    this.vida = vida;
    this.cfg = scene.estrelaBelem || {};
    // Pulsação irregular e cintilar dos raios (fase 1).
    this.pulseNoise = new Noise(seed + 301, 5, cycleSeconds, 2);
    this.rayNoise = new Noise(seed + 302, 0.9, cycleSeconds, 2);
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
    this.wide = glowSprite(256, t.corHalo || '#ffd27a', [
      [0, 0.5],
      [0.2, 0.25],
      [0.5, 0.07],
      [1, 0],
    ]);
  }

  draw(ctx, t, intensity, layout) {
    const th = this.theme;
    const I = Math.max(0, intensity * Number(th.brilho ?? 1));
    if (I <= 0.001) return;
    const v = this.vida;
    const f = v ? v.planeFactor('longe') : 0;
    const x = layout.px(this.cfg.x ?? 0.5) + (v ? v.camX * f : 0);
    const y = layout.py(this.cfg.y ?? -0.6) + (v ? v.camY * f : 0);
    const organic = v && v.is('luz');
    const flick = organic ? Number(v.p('luz').tremeluzir ?? 0.09) : 0;
    const pulse = organic
      ? 1 + 0.07 * this.pulseNoise.at(t) * 1.4
      : 1 + 0.07 * Math.sin(W_PULSE * t);
    const rayFlick = organic ? 1 + flick * this.rayNoise.at(t) : 1;
    const s = layout.size(this.cfg.tamanho ?? 0.09) * (0.7 + 0.3 * Math.min(I, 1)) * pulse;

    ctx.globalCompositeOperation = 'lighter';

    if (v && v.is('brilhoLargo')) {
      const bl = v.p('brilhoLargo');
      const RW = s * Number(th.raioHalo ?? 3) * Number(bl.raio ?? 2.4);
      ctx.globalAlpha = Math.min(1, I * Number(bl.intensidade ?? 0.35));
      ctx.drawImage(this.wide, x - RW, y - RW, RW * 2, RW * 2);
    }

    const R = s * Number(th.raioHalo ?? 3);
    ctx.globalAlpha = Math.min(1, I * 0.85);
    ctx.drawImage(this.halo, x - R, y - R, R * 2, R * 2);

    ctx.globalAlpha = Math.min(1, (0.35 + 0.65 * I) * rayFlick);
    ctx.fillStyle = th.cor || '#ffffff';
    const sr = s * rayFlick;
    ctx.setTransform(sr, 0, 0, sr, x, y);
    ctx.fill(this.rays);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const c = s * 0.9;
    ctx.globalAlpha = 1;
    ctx.drawImage(this.core, x - c, y - c, c * 2, c * 2);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
