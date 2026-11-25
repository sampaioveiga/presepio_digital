// Nuvens (config/ceu.json → nuvens): poucas, finas e translúcidas, em 2-3
// camadas a velocidades diferentes. Passam à frente das estrelas e da lua
// (atenuam-nas) e ganham uma borda iluminada do lado da lua ou da Estrela de
// Belém quando passam perto.
//
// As formas são geradas ao arrancar (manchas suaves sobrepostas, com a
// semente) e guardadas em canvas fora do ecrã; em cada frame só há drawImage.
// Cada nuvem dá um número inteiro de voltas por ciclo: sem salto na emenda.

import { TAU, clamp, hash01, makeCanvas, mulberry32 } from '../core/math.js';
import { Wobble } from '../core/noise.js';

const CW = 360, CH = 130; // tamanho do sprite base
const DIRS = 4; // borda iluminada de: esquerda, direita, cima, baixo

export class Clouds {
  constructor(ceu, vida, seed, cycleSeconds) {
    this.cfg = (ceu && ceu.nuvens) || {};
    this.vida = vida;
    this.cycle = cycleSeconds;
    const nShapes = Math.max(1, Math.floor(this.cfg.formas ?? 6));
    this.masks = [];
    for (let i = 0; i < nShapes; i++) this.masks.push(cloudMask(seed * 97 + i * 13));
    // Bordas: máscara menos a máscara deslocada para o lado da luz.
    this.rimMasks = this.masks.map((m) => [0, 1, 2, 3].map((d) => rimMask(m, d)));
    this.tinted = [];
    this.rims = [];
    // Instâncias.
    this.clouds = [];
    let n = 0;
    (this.cfg.camadas || []).forEach((L, li) => {
      const q = Math.max(0, Math.floor(L.quantidade ?? 1));
      for (let i = 0; i < q; i++, n++) {
        const h = (k) => hash01(seed + 900 + n * 7, k);
        const [y0, y1] = L.altura || [0.08, 0.3];
        this.clouds.push({
          layer: li,
          shape: Math.floor(h(1) * nShapes),
          phase: (i + h(2) * 0.6) / q, // espalhadas ao longo do percurso
          loops: Math.max(1, Math.round(L.voltasPorCiclo ?? 1)),
          scale: Number(L.escala ?? 1) * (0.8 + 0.4 * h(3)),
          sy: 0.75 + 0.5 * h(4),
          flip: h(5) < 0.5,
          yk: y0 + (y1 - y0) * h(6),
          alpha: Number(L.opacidade ?? 0.55) * (0.8 + 0.3 * h(7)),
          breath: new Wobble(seed + 950 + n * 5, 40 + 30 * h(8), cycleSeconds, { warp: 1, ampMod: 0.3 }),
          plane: 0.4 + 0.3 * li, // parallax: as da frente mexem mais
        });
      }
    });
  }

  setTheme(theme) {
    const t = theme.nuvens || {};
    const cor = t.cor || '#1c2436';
    const rim = t.corBorda || '#c8d4f0';
    this.themeAlpha = Number(t.opacidade ?? 1);
    this.tinted = this.masks.map((m) => tint(m, cor));
    this.rims = this.rimMasks.map((dirs) => dirs.map((m) => tint(m, rim)));
  }

  // lights: [{x, y, k}] (lua e estrela), em píxeis; k = força 0..1.
  draw(ctx, t, layout, moon, star) {
    if (this.cfg.ativo === false || !this.clouds.length) return;
    const W = layout.W, H = layout.H;
    const v = this.vida;
    const camX = v && v.is('parallax') ? v.camX : 0;
    const camY = v && v.is('parallax') ? v.camY : 0;
    // As nuvens nunca descem abaixo do topo da casota.
    const yMax = layout.cy - layout.ch * 0.08;
    const reach = Number(this.cfg.alcanceLuz ?? 0.32) * W;
    const rimK = Number(this.cfg.bordaIluminada ?? 0.7);

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      const w = W * 0.28 * c.scale * (1 + 0.04 * c.breath.at(t));
      const h = w * (CH / CW) * c.sy;
      const wrap = W + w;
      // Posição: da direita para a esquerda, número inteiro de voltas por ciclo.
      const u = (c.phase + (c.loops * t) / this.cycle) % 1;
      const x = W - u * wrap + camX * c.plane;
      let y = c.yk * H + camY * c.plane;
      if (y + h * 0.5 > yMax) y = yMax - h * 0.5;
      if (y + h * 0.5 < 0) continue;
      const left = x - w / 2, top = y - h / 2;
      const a = clamp(c.alpha * this.themeAlpha, 0, 1);

      ctx.globalAlpha = a;
      if (c.flip) {
        ctx.setTransform(-1, 0, 0, 1, x * 2, 0);
      }
      ctx.drawImage(this.tinted[c.shape], left, top, w, h);

      // Borda iluminada do lado da fonte de luz mais forte.
      if (rimK > 0) {
        let best = 0, dx = 0, dy = 0;
        if (moon && moon.light > 0) {
          const ddx = moon.x - x, ddy = moon.y - y;
          const k = moon.light * 0.8 * clamp(1 - Math.hypot(ddx, ddy) / (reach + w * 0.4), 0, 1);
          if (k > best) { best = k; dx = ddx; dy = ddy; }
        }
        if (star && star.k > 0) {
          const ddx = star.x - x, ddy = star.y - y;
          const k = star.k * clamp(1 - Math.hypot(ddx, ddy) / (reach * 1.2 + w * 0.4), 0, 1);
          if (k > best) { best = k; dx = ddx; dy = ddy; }
        }
        if (best > 0.01) {
          // Com a nuvem espelhada, esquerda/direita trocam.
          const sx = c.flip ? -dx : dx;
          const dir = Math.abs(sx) * 0.6 > Math.abs(dy) ? (sx < 0 ? 0 : 1) : dy < 0 ? 2 : 3;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = clamp(best * rimK, 0, 1);
          ctx.drawImage(this.rims[c.shape][dir], left, top, w, h);
          ctx.globalCompositeOperation = 'source-over';
        }
      }
      if (c.flip) ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.globalAlpha = 1;
  }
}

// Máscara de nuvem: manchas suaves ao longo de uma elipse achatada, mais
// densas ao centro, com a base um pouco mais lisa.
function cloudMask(seed) {
  const rnd = mulberry32(seed);
  const c = makeCanvas(CW, CH);
  const g = c.getContext('2d');
  const blobs = 14 + Math.floor(rnd() * 8);
  for (let i = 0; i < blobs; i++) {
    const u = rnd() * 2 - 1; // -1..1 ao longo da nuvem
    const x = CW / 2 + u * CW * 0.36;
    const y = CH * 0.55 - (1 - u * u) * CH * 0.12 * rnd() + (rnd() - 0.5) * CH * 0.12;
    const r = CH * (0.18 + 0.22 * (1 - Math.abs(u)) * rnd() + 0.08);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.42)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  // Fios finos (nuvem esfiapada): elipses compridas e ténues.
  for (let i = 0; i < 3; i++) {
    const x = CW * (0.3 + 0.4 * rnd());
    const y = CH * (0.5 + 0.15 * (rnd() - 0.5));
    g.save();
    g.translate(x, y);
    g.scale(1, 0.18);
    const r = CW * (0.25 + 0.15 * rnd());
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    g.restore();
  }
  // Desfoca tudo: sem bordas de círculos, aspeto de véu.
  const b = makeCanvas(CW, CH);
  const bg = b.getContext('2d');
  bg.filter = 'blur(7px)';
  bg.drawImage(c, 0, 0);
  bg.filter = 'none';
  return b;
}

// Borda do lado `dir` (0 esq., 1 dir., 2 cima, 3 baixo): a máscara menos a
// máscara deslocada para dentro, desfocada.
function rimMask(mask, dir) {
  const c = makeCanvas(CW, CH);
  const g = c.getContext('2d');
  const d = 14;
  const ox = dir === 0 ? d : dir === 1 ? -d : 0;
  const oy = dir === 2 ? d * 0.6 : dir === 3 ? -d * 0.6 : 0;
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(mask, ox, oy);
  g.drawImage(mask, ox, oy);
  g.globalCompositeOperation = 'source-over';
  // Suaviza.
  const s = makeCanvas(CW, CH);
  const sg = s.getContext('2d');
  sg.filter = 'blur(3px)';
  sg.drawImage(c, 0, 0);
  sg.filter = 'none';
  // Reforça (a diferença é ténue): soma uma segunda cópia desfocada.
  sg.globalCompositeOperation = 'lighter';
  sg.filter = 'blur(3px)';
  sg.drawImage(c, 0, 0);
  sg.filter = 'none';
  sg.globalCompositeOperation = 'source-over';
  return s;
}

function tint(mask, hex) {
  const c = makeCanvas(CW, CH);
  const g = c.getContext('2d');
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = hex;
  g.fillRect(0, 0, CW, CH);
  return c;
}
