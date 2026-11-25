// Estrela de Belém: halo largo, raios (com o raio longo a apontar para a
// casota), núcleo com pulsação orgânica e, na Fase 2 (config/ceu.json):
//   - raios longos e finos a rodar devagar (voltas inteiras por ciclo);
//   - cauda de cometa na direção da casota, com partículas finas a cair ao
//     longo dela e a desvanecer (posição de cada uma = função do tempo);
//   - feixe de luz suave até ao telhado da casota real (pista "feixe");
//   - reforço do brilho nos momentos-chave (pista "reforcoEstrela").
// Desenha-se em duas partes: drawBack (feixe, cauda, partículas; por trás
// das nuvens não, à frente) e drawCore (halo, raios, núcleo).

import { TAU, clamp, glowSprite, hash01, loopFrequency, makeCanvas, rgba } from '../core/math.js';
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

function rayPath(list) {
  const p = new Path2D();
  for (const [deg, len, w] of list) {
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
  constructor(scene, vida, seed, cycleSeconds, ceu) {
    W_PULSE = loopFrequency(6, cycleSeconds);
    this.vida = vida;
    this.cfg = scene.estrelaBelem || {};
    this.ceu = (ceu && ceu.estrelaBelem) || {};
    this.cycle = cycleSeconds;
    // Pulsação irregular e cintilar dos raios (fase 1).
    this.pulseNoise = new Noise(seed + 301, 5, cycleSeconds, 2);
    this.rayNoise = new Noise(seed + 302, 0.9, cycleSeconds, 2);
    this.spinNoise = new Noise(seed + 303, 3, cycleSeconds, 2);
    this.rays = rayPath(RAYS);
    // Raios rotativos.
    const RR = this.ceu.raiosRotativos || {};
    const n = Math.max(0, Math.floor(RR.quantidade ?? 6));
    const list = [];
    for (let i = 0; i < n; i++) list.push([(360 * i) / n + 15, Number(RR.comprimento ?? 5.5), Number(RR.largura ?? 0.05)]);
    this.spinRays = rayPath(list);
    this.wSpin = (TAU * Math.max(1, Math.round(RR.voltasPorCiclo ?? 1))) / cycleSeconds / Math.max(1, n); // 1/n de volta = simetria
    // Partículas da cauda: vidas que dividem o ciclo (emenda invisível).
    const C = this.ceu.cauda || {};
    const np = Math.max(0, Math.floor(C.particulas ?? 48));
    const [l0, l1] = C.vidaSeg || [5, 9];
    this.parts = [];
    for (let i = 0; i < np; i++) {
      const L0 = l0 + (l1 - l0) * hash01(seed + 320, i);
      const count = Math.max(1, Math.round(cycleSeconds / L0));
      const L = cycleSeconds / count;
      this.parts.push({ L, count, off: hash01(seed + 321, i) * L, salt: seed + 330 + i * 3 });
    }
    this.theme = null;
    // Estado do frame (lido pelo céu, pela lua e pelas nuvens).
    this.x = 0;
    this.y = 0;
    this.s = 0;
    this.r = 0;
    this.k = 0; // 0..1, força da luz (para as bordas das nuvens)
    this.I = 0;
    this._beamFor = '';
    this._beamDist = 0;
    this._beamCw = -1;
    this.beam = null;
  }

  setTheme(theme) {
    const t = (this.theme = theme.estrelaBelem || {});
    const halo = t.corHalo || '#ffd27a';
    const cor = t.cor || '#ffffff';
    this.halo = glowSprite(256, halo, [
      [0, 0.9],
      [0.1, 0.55],
      [0.35, 0.18],
      [0.7, 0.04],
      [1, 0],
    ]);
    this.core = glowSprite(128, cor, [
      [0, 1],
      [0.2, 1],
      [0.45, 0.5],
      [1, 0],
    ]);
    this.wide = glowSprite(256, halo, [
      [0, 0.5],
      [0.2, 0.25],
      [0.5, 0.07],
      [1, 0],
    ]);
    this.dot = glowSprite(32, cor, [
      [0, 1],
      [0.25, 0.6],
      [0.6, 0.12],
      [1, 0],
    ]);
    this.tail = tailSprite(halo, cor);
    this._beamFor = ''; // refazer o feixe com a cor nova
  }

  // Posição, tamanho e intensidade deste frame.
  update(t, intensity, boost, layout) {
    const th = this.theme;
    const v = this.vida;
    const reforco = 1 + Number(this.ceu.reforco ?? 0.6) * boost;
    const I = Math.max(0, intensity * Number(th.brilho ?? 1)) * reforco;
    const f = v ? v.planeFactor('longe') : 0;
    this.x = layout.px(this.cfg.x ?? 0.5) + (v ? v.camX * f : 0);
    this.y = layout.py(this.cfg.y ?? -0.6) + (v ? v.camY * f : 0);
    const organic = v && v.is('luz');
    const pulse = organic ? 1 + 0.07 * this.pulseNoise.at(t) * 1.4 : 1 + 0.07 * Math.sin(W_PULSE * t);
    this.s = layout.size(this.cfg.tamanho ?? 0.09) * (0.7 + 0.3 * Math.min(I, 1)) * pulse * (0.9 + 0.1 * reforco);
    this.r = this.s;
    this.I = I;
    this.k = clamp(I, 0, 1);
    this.pulse = pulse;
  }

  // Feixe até ao telhado, cauda de cometa e partículas.
  drawBack(ctx, t, beamLevel, layout) {
    const I = this.I;
    if (I <= 0.001) return;
    const x = this.x, y = this.y, s = this.s;
    // Alvo: o ponto mais alto do telhado real (máscara da calibração).
    const tx = layout.roofX ?? layout.px(0.5), ty = layout.roofY ?? layout.cy;
    let dx = tx - x, dy = ty - y;
    const dist = Math.hypot(dx, dy);
    if (dist < s * 2) return;
    const ux = dx / dist, uy = dy / dist;
    ctx.globalCompositeOperation = 'lighter';

    // Feixe: sprite (trapézio suave) refeito só quando a geometria muda.
    const B = this.ceu.feixe || {};
    if (B.ativo !== false && beamLevel > 0.002) {
      // Refaz só se a distância/casota mudarem bastante (ou mudar o tema).
      if (!this.beam || this._beamFor === '' || Math.abs(dist - this._beamDist) > 6 || this._beamCw !== layout.version) {
        this.beam = beamSprite(dist, layout.cw * Number(B.larguraBase ?? 0.55), layout.cw * Number(B.larguraTopo ?? 0.06), this.theme.corHalo || '#ffd27a');
        this._beamFor = 'ok';
        this._beamDist = dist;
        this._beamCw = layout.version;
      }
      const bw = this.beam.width;
      ctx.globalAlpha = clamp(beamLevel * Number(B.intensidade ?? 0.28) * Math.min(1.5, I), 0, 1);
      // Eixo y do sprite ao longo da direção estrela → telhado.
      ctx.setTransform(uy, -ux, ux, uy, x, y);
      ctx.drawImage(this.beam, -bw / 2, 0, bw, dist);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    // Cauda de cometa.
    const C = this.ceu.cauda || {};
    if (C.ativo !== false) {
      const len = dist * Number(C.comprimento ?? 0.45);
      const wid = s * Number(C.largura ?? 0.6) * 2;
      ctx.globalAlpha = clamp(I * Number(C.brilho ?? 0.5), 0, 1);
      ctx.setTransform(uy, -ux, ux, uy, x, y);
      ctx.drawImage(this.tail, -wid / 2, 0, wid, len);
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // Partículas finas a cair ao longo da cauda.
      const pk = Number(C.brilhoParticulas ?? 0.8) * Math.min(1, I);
      const dot = (layout.H / 720) * 5;
      for (let i = 0; i < this.parts.length; i++) {
        const p = this.parts[i];
        const tt = t + p.off;
        const age = (tt % p.L) / p.L; // 0..1
        const j = Math.floor(tt / p.L) % p.count; // nº da "vida" (periódico)
        const along = len * Math.pow(age, 0.85) * (0.9 + 0.25 * hash01(p.salt, j));
        const side = (hash01(p.salt + 1, j) - 0.5) * wid * (0.3 + 0.9 * age);
        const px = x + ux * along - uy * side;
        const py = y + uy * along + ux * side;
        const a = pk * Math.sin(Math.PI * Math.min(1, age * 1.4)) * (1 - age) * (0.5 + 0.5 * hash01(p.salt + 2, j));
        if (a <= 0.01) continue;
        const d = dot * (0.6 + 0.7 * hash01(p.salt + 2, j));
        ctx.globalAlpha = a > 1 ? 1 : a;
        ctx.drawImage(this.dot, px - d / 2, py - d / 2, d, d);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawCore(ctx, t) {
    const th = this.theme;
    const I = this.I;
    if (I <= 0.001) return;
    const v = this.vida;
    const x = this.x, y = this.y, s = this.s;
    const organic = v && v.is('luz');
    const flick = organic ? Number(v.p('luz').tremeluzir ?? 0.09) : 0;
    const rayFlick = organic ? 1 + flick * this.rayNoise.at(t) : 1;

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

    // Raios longos e finos a rodar devagar.
    const RR = this.ceu.raiosRotativos || {};
    if (RR.ativo !== false) {
      const ang = this.wSpin * t;
      const sk = s * (1 + 0.08 * this.spinNoise.at(t));
      const c = Math.cos(ang) * sk, n = Math.sin(ang) * sk;
      ctx.globalAlpha = clamp(I * Number(RR.brilho ?? 0.35) * (0.8 + 0.2 * this.spinNoise.at(t + 7)), 0, 1);
      ctx.fillStyle = th.corHalo || '#ffd27a';
      ctx.setTransform(c, n, -n, c, x, y);
      ctx.fill(this.spinRays);
    }

    ctx.globalAlpha = Math.min(1, (0.35 + 0.65 * Math.min(I, 1.2)) * rayFlick);
    ctx.fillStyle = th.cor || '#ffffff';
    const sr = s * rayFlick;
    ctx.setTransform(sr, 0, 0, sr, x, y);
    ctx.fill(this.rays);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const cr = s * 0.9;
    ctx.globalAlpha = 1;
    ctx.drawImage(this.core, x - cr, y - cr, cr * 2, cr * 2);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

// Cauda: estreita e brilhante junto à estrela, a alargar e a desvanecer.
function tailSprite(halo, core) {
  const w = 64, h = 256;
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, rgba(core, 0.9));
  grad.addColorStop(0.15, rgba(halo, 0.55));
  grad.addColorStop(0.6, rgba(halo, 0.15));
  grad.addColorStop(1, rgba(halo, 0));
  g.fillStyle = grad;
  g.filter = 'blur(4px)';
  g.beginPath();
  g.moveTo(w / 2 - 3, 0);
  g.lineTo(w / 2 + 3, 0);
  g.lineTo(w - 6, h);
  g.lineTo(6, h);
  g.closePath();
  g.fill();
  g.filter = 'none';
  return c;
}

// Feixe: trapézio muito suave, mais forte a meio, a desvanecer nas pontas
// (no topo para não "colar" na estrela; em baixo antes do telhado).
function beamSprite(len, wBase, wTop, hex) {
  const pad = Math.ceil(wBase * 0.25);
  const w = Math.max(8, Math.ceil(wBase + pad * 2));
  const h = Math.max(8, Math.ceil(len));
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, rgba(hex, 0));
  grad.addColorStop(0.12, rgba(hex, 0.5));
  grad.addColorStop(0.55, rgba(hex, 0.35));
  grad.addColorStop(0.9, rgba(hex, 0.12));
  grad.addColorStop(1, rgba(hex, 0));
  g.fillStyle = grad;
  g.filter = `blur(${Math.max(4, Math.round(wBase * 0.12))}px)`;
  g.beginPath();
  g.moveTo(w / 2 - wTop / 2, 0);
  g.lineTo(w / 2 + wTop / 2, 0);
  g.lineTo(w / 2 + wBase / 2, h);
  g.lineTo(w / 2 - wBase / 2, h);
  g.closePath();
  g.fill();
  g.filter = 'none';
  return c;
}
