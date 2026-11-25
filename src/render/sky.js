// Camada do céu: fundo (sólido ou degradê), chão e campo de estrelas.
//
// Estrelas (Fase 2, config/ceu.json → estrelas):
//   - três camadas (fundo, meio, frente), geradas uma vez com a semente: o
//     céu é sempre o mesmo, com "constelações" reconhecíveis;
//   - cada estrela tem um tom subtil (frio, quente, azulado, amarelado);
//   - cintilar com ruído suave, mais rápido nas pequenas e lento nas grandes;
//   - as da frente têm halo largo e uma cruz discreta (sprites pré-desenhados);
//   - aparecem por camadas no início do ciclo (pista "estrelas");
//   - o campo roda muito devagar e volta à posição inicial no fim do ciclo;
//   - nunca sobre a casota nem perto da Estrela de Belém.
// Por frame só há drawImage de sprites; nada é alocado.

import { TAU, clamp, glowSprite, makeCanvas, mixColor, mulberry32, rgba } from '../core/math.js';
import { Noise } from '../core/noise.js';

const SPRITE = 64;

export class Sky {
  constructor(W, H, scene, seed, cycleSeconds, vida, ceu) {
    this.vida = vida;
    this.W = W;
    this.H = H;
    this.scene = scene;
    this.cfg = (ceu && ceu.estrelas) || {};
    this.rot = (ceu && ceu.rotacao) || {};
    this.cycle = cycleSeconds;
    this.theme = null;
    this.bg = null;
    this._builtFor = -1;
    this.layers = this._makeStars(seed, cycleSeconds);
    this.wRot = TAU / cycleSeconds; // uma oscilação por ciclo
    this.excl = { bx: 0, by: 0, br: 0 }; // zona livre da Estrela de Belém (definida por quem a desenha)
  }

  _makeStars(seed, cycle) {
    const layersCfg = Array.isArray(this.cfg.camadas) ? this.cfg.camadas : [];
    const scale = this.H / 720;
    const nTints = Math.max(1, (this.cfg.cores || []).length);
    // Gera numa área maior do que a imagem, para a rotação não deixar cantos vazios.
    const mx = this.W * 0.06, my = this.H * 0.06;
    return layersCfg.map((L, li) => {
      const rnd = mulberry32((seed | 0) * 7 + 101 * (li + 1));
      const n = Math.max(0, Math.floor(L.quantidade ?? 0));
      const [r0, r1] = L.raio || [0.6, 1.2];
      const [b0, b1] = L.brilho || [0.4, 0.8];
      const [p0, p1] = L.cintilarSeg || [1, 3];
      const stars = [];
      for (let i = 0; i < n; i++) {
        const k = rnd();
        stars.push({
          x: -mx + rnd() * (this.W + 2 * mx),
          y: -my + rnd() * (this.H + 2 * my),
          r: (r0 + (r1 - r0) * k) * scale,
          base: b0 + (b1 - b0) * rnd(),
          tint: Math.floor(rnd() * nTints),
          rank: rnd(),
          noise: new Noise((seed | 0) * 31 + li * 10007 + i, p0 + (p1 - p0) * rnd(), cycle, 2),
        });
      }
      return {
        stars,
        twinkle: clamp(Number(L.cintilacao ?? 0.4), 0, 1),
        isFront: li === layersCfg.length - 1,
        sprites: [],
        halos: [],
        crosses: [],
      };
    });
  }

  setTheme(theme) {
    this.theme = theme;
    this._builtFor = -1;
    const st = theme.estrelas || {};
    const base = st.cor || '#ffffff';
    const tints = this.cfg.cores || [base];
    const ki = Number(this.cfg.intensidadeCor ?? 0.35);
    const colors = tints.map((c) => {
      const m = mixColor(base, c, ki); // "rgb(r, g, b)"
      const [r, g, b] = m.match(/\d+/g).map(Number);
      return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
    });
    for (const L of this.layers) {
      L.sprites = colors.map((c) =>
        glowSprite(SPRITE, c, [
          [0, 1],
          [0.12, 0.95],
          [0.3, 0.35],
          [0.6, 0.08],
          [1, 0],
        ]),
      );
      if (L.isFront) {
        L.halos = colors.map((c) =>
          glowSprite(SPRITE, c, [
            [0, 0.45],
            [0.2, 0.18],
            [0.55, 0.04],
            [1, 0],
          ]),
        );
        L.crosses = colors.map((c) => crossSprite(c));
      }
    }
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

  // Zona livre à volta da Estrela de Belém (em píxeis), atualizada por frame.
  setExclusion(x, y, r) {
    this.excl.bx = x;
    this.excl.by = y;
    this.excl.br = r;
  }

  drawStars(ctx, t, visible, layout) {
    if (this.cfg.ativo === false) return;
    const st = this.theme.estrelas || {};
    const bright = Number(st.brilho ?? 1);
    const twTheme = clamp(Number(st.cintilacao ?? 0.45), 0, 1) / 0.45; // o tema escala a cintilação
    const fadeH = clamp(Number(st.desvanecerHorizonte ?? 0), 0, 1);
    const horizon = layout.horizonY;
    const margin = Number(this.cfg.margemCasota ?? 0.06) * layout.cw;
    const mx0 = layout.cx - margin;
    const mx1 = layout.cx + layout.cw + margin;
    const my0 = layout.cy - margin;
    const { bx, by, br } = this.excl;
    const br2 = br * br;
    const haloK = Number(this.cfg.halo ?? 0.45);
    const crossK = Number(this.cfg.cruz ?? 0.35);
    const vida = this.vida;

    // Rotação lenta do campo (vai e volta uma vez por ciclo) + parallax.
    let cos = 1, sin = 0, cxr = 0, cyr = 0;
    if (this.rot.ativo !== false) {
      const a = ((Number(this.rot.grausMax ?? 1.5) * Math.PI) / 180) * Math.sin(this.wRot * t);
      cos = Math.cos(a);
      sin = Math.sin(a);
      const c = this.rot.centro || [0.5, -0.9];
      cxr = c[0] * this.W;
      cyr = c[1] * this.H;
    }
    const f = vida ? vida.planeFactor('ceu') : 0;
    const ox = vida ? vida.camX * f : 0;
    const oy = vida ? vida.camY * f : 0;

    ctx.globalCompositeOperation = 'lighter';
    const nL = this.layers.length;
    for (let li = 0; li < nL; li++) {
      const L = this.layers[li];
      // Aparecimento por camadas: frente primeiro, fundo por último.
      const order = nL - 1 - li; // frente = 0
      const lv = clamp((visible - order / nL) * nL, 0, 1);
      if (lv <= 0) continue;
      const tw = clamp(L.twinkle * twTheme, 0, 1);
      for (let i = 0; i < L.stars.length; i++) {
        const s = L.stars[i];
        const dx0 = s.x - cxr, dy0 = s.y - cyr;
        const x = cxr + dx0 * cos - dy0 * sin + ox;
        const y = cyr + dx0 * sin + dy0 * cos + oy;
        if (x < -10 || x > this.W + 10 || y < -10) continue;
        if (y >= horizon - s.r * 2) continue;
        if (x > mx0 && x < mx1 && y > my0) continue; // sobre a casota
        const ex = x - bx, ey = y - by;
        if (ex * ex + ey * ey < br2) continue; // junto à Estrela de Belém
        const appear = clamp((lv - s.rank * 0.85) / 0.15, 0, 1);
        if (appear <= 0) continue;
        const osc = clamp(s.noise.at(t) * 1.6, -1, 1);
        let a = s.base * (1 - tw * (0.5 - 0.5 * osc)) * appear * bright;
        if (fadeH > 0) {
          const k = y / horizon;
          a *= 1 - fadeH * k * k * k;
        }
        if (a <= 0.01) continue;
        const d = s.r * 4;
        ctx.globalAlpha = a > 1 ? 1 : a;
        ctx.drawImage(L.sprites[s.tint], x - d / 2, y - d / 2, d, d);
        if (L.isFront) {
          if (haloK > 0) {
            const D = d * 4.5;
            ctx.globalAlpha = Math.min(1, a * haloK);
            ctx.drawImage(L.halos[s.tint], x - D / 2, y - D / 2, D, D);
          }
          if (crossK > 0) {
            const C = d * 3.2;
            ctx.globalAlpha = Math.min(1, a * crossK * (0.7 + 0.3 * osc));
            ctx.drawImage(L.crosses[s.tint], x - C / 2, y - C / 2, C, C);
          }
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

// Cruz de raios fina e suave (para as estrelas da frente).
function crossSprite(hex) {
  const S = 64;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const h = S / 2;
  for (const [w, len] of [
    [1.6, h],
    [0.9, h * 0.55],
  ]) {
    for (const vertical of [false, true]) {
      const grad = vertical ? g.createLinearGradient(h, h - len, h, h + len) : g.createLinearGradient(h - len, h, h + len, h);
      grad.addColorStop(0, rgba(hex, 0));
      grad.addColorStop(0.5, rgba(hex, len === h ? 0.9 : 0.5));
      grad.addColorStop(1, rgba(hex, 0));
      g.fillStyle = grad;
      if (len !== h) {
        // cruz menor, rodada 45°
        g.save();
        g.translate(h, h);
        g.rotate(Math.PI / 4);
        g.translate(-h, -h);
      }
      if (vertical) g.fillRect(h - w / 2, h - len, w, len * 2);
      else g.fillRect(h - len, h - w / 2, len * 2, w);
      if (len !== h) g.restore();
    }
  }
  return c;
}
