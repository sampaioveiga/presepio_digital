// Aldeia (Fase 4, entrega 1): paisagem estática pré-desenhada + o que mexe
// sempre. Tudo em unidades da casota, nas zonas de config/aldeia.json.
//
//   à esquerda (fundo): colina do moinho, moinho de vento (velas a girar com
//                       o vento), castanheiro; (meio) oliveiras na encosta
//                       dos pastores (desenhadas depois das colinas);
//   à direita (fundo):  colina da aldeia, casario com chaminés (fumo) e
//                       janelas que acendem e apagam devagar, forno;
//            (meio):    fonte, rio com reflexos da lua e das estrelas,
//                       ponte de pedra em arco, azenha com a roda a girar.
//
// O que não mexe é desenhado uma vez por lado (esquerdo/direito) num canvas
// fora do ecrã, refeito só quando a casota ou o tema mudam. Em cada frame só
// se desenha o que mexe: velas, roda, copas, reflexos, fumo, janelas.
// Tudo é função do tempo do ciclo (periódico): a emenda continua invisível.
// Perspetiva atmosférica: as cores tendem para a névoa e escurecem (mais no
// fundo do que no meio); nada é mais brilhante do que a manjedoura.

import { TAU, clamp, glowSprite, hash01, lerp, makeCanvas, mixColor, mulberry32 } from '../core/math.js';
import { Noise } from '../core/noise.js';

const FOG = { fundo: [0.5, 0.52], meio: [0.3, 0.72] }; // [mistura com a névoa, brilho]

export class Village {
  constructor(cfg, vida, seed, cycleSeconds, narrative) {
    this.cfg = cfg || {};
    this.el = this.cfg.elementos || {};
    this.vida = vida;
    this.nar = narrative;
    this.seed = seed | 0;
    this.cycle = cycleSeconds;
    this.zones = {};
    for (const z of this.cfg.zonas || []) this.zones[z.id] = z;
    this.on = this.cfg.ativo !== false;
    this.tm = !!this.cfg.transmontano;
    // Vento: rajadas lentas, partilhadas pelo moinho e pelas árvores.
    const V = this.cfg.vento || {};
    this.gust = new Noise(seed + 4000, Number(V.rajadaSeg ?? 28), cycleSeconds, 2);
    const turn = Number(V.voltaVelasSeg ?? 14);
    this.millTurns = Math.max(1, Math.round(cycleSeconds / turn));
    this.wheelTurns = Math.max(1, Math.round(cycleSeconds / Number(this.el.azenha?.voltaSeg ?? 9)));
    this.windVar = Number(V.variacao ?? 3.2);
    // Janelas: acendem/apagam devagar (ruído lento com limiar).
    this.winNoise = [];
    for (let i = 0; i < 16; i++) this.winNoise.push(new Noise(seed + 4100 + i * 3, 70 + 40 * hash01(seed + 4099, i), cycleSeconds, 2));
    this.shimmer = new Noise(seed + 4200, 1.6, cycleSeconds, 2);
    // Fumo das chaminés e gotas da azenha: partículas periódicas, número fixo.
    this.smoke = pool(18, 7, 11, seed + 4300, cycleSeconds);
    this.drops = pool(8, 0.9, 1.4, seed + 4400, cycleSeconds);
    this.ovenBoost = 0; // a padeira abre o forno (definido pelas figuras)
    this.ovenFlicker = new Noise(seed + 4600, 0.5, cycleSeconds, 2);
    this._for = -1;
    this.left = null;
    this.right = null;
    this.front = null;
    this.windows = [];
    this.chimneys = [];
    this.trees = [];
    this.geo = {};
  }

  enabled(id) {
    return this.on && (this.el[id]?.ativo ?? true) !== false;
  }

  setTheme(theme) {
    this.theme = theme.aldeia || {};
    this.fogHex = this.vida.p('profundidade').corNevoa || '#1b2b58';
    this._for = -1;
    const A = this.theme;
    this.winGlow = glowSprite(64, A.janela || '#ffb45c', [
      [0, 0.8],
      [0.3, 0.35],
      [1, 0],
    ]);
    this.smokeSprite = glowSprite(64, A.fumo || '#8a90a0', [
      [0, 0.45],
      [0.5, 0.2],
      [1, 0],
    ]);
    this.dropSprite = glowSprite(16, A.reflexo || '#cfdcff', [
      [0, 1],
      [1, 0],
    ]);
  }

  // Cor de um elemento com perspetiva atmosférica (plano 'fundo' ou 'meio').
  _c(hex, plane = 'fundo') {
    const [k, b] = FOG[plane] || FOG.fundo;
    return mixColor(hex, this.fogHex, k, b);
  }

  _pal() {
    const A = this.theme || {};
    const tm = this.tm;
    return {
      parede: tm ? A.granito || '#77787c' : A.parede || '#cfc8bb',
      telhado: tm ? A.xisto || '#34373d' : A.telhado || '#8a4632',
      pedra: A.pedra || '#6f6b66',
      madeira: A.madeira || '#5a4330',
      colina: A.colina || '#111727',
      colinaTopo: A.colinaTopo || '#1a2236',
      arvore: tm ? A.castanheiro || '#1d2a1f' : A.arvore || '#1c2a24',
      oliveira: A.oliveira || '#29342c',
      agua: A.agua || '#0d1a33',
      porta: A.porta || '#3a2a20',
      vela: A.vela || '#d8d2c4',
    };
  }

  // ---------- construção (uma vez por calibração/tema) ----------

  _build(layout) {
    const L = layout;
    const P = this._pal();
    const X = (u) => L.px(u), Y = (v) => L.py(v);
    const cw = L.cw, ch = L.ch;
    const g0 = this.geo;
    const rnd = mulberry32(this.seed * 31 + 7);

    // Caixas de cada lado (o que fica de fora da zona central).
    const lx1 = Math.max(1, Math.floor(X(-0.2)));
    const rx0 = Math.min(L.W - 1, Math.ceil(X(1.12)));
    const top = Math.max(0, Math.floor(Y(0.15)));
    const bot = Math.ceil(L.horizonY) + 2;
    g0.left = { x: 0, y: top, w: lx1, h: Math.max(1, bot - top) };
    g0.right = { x: rx0, y: top, w: Math.max(1, L.W - rx0), h: Math.max(1, bot - top) };
    this.left = makeCanvas(g0.left.w, g0.left.h);
    this.right = makeCanvas(g0.right.w, g0.right.h);
    const gl = this.left.getContext('2d');
    const gr = this.right.getContext('2d');
    gl.translate(-g0.left.x, -g0.left.y);
    gr.translate(-g0.right.x, -g0.right.y);
    this.windows = [];
    this.chimneys = [];
    this.trees = [];
    this.doors = [];

    // ===== Esquerda: colina do moinho, moinho, castanheiro =====
    const zm = this.zones.colinaMoinho;
    if (this.on && zm) {
      ridge(gl, X(zm.x - 0.15), X(zm.x + zm.w), Y(zm.y + 0.04), L.horizonY, ch * 0.1, this._c(P.colinaTopo), this._c(P.colina), rnd);
    }
    const zmo = this.zones.moinho;
    if (this.enabled('moinho') && zmo) {
      const bx = X(zmo.x + zmo.w / 2), by = Y(zmo.y + zmo.h);
      const tw = cw * zmo.w * 0.5, th = ch * zmo.h * 0.62;
      // Torre redonda caiada (cónica) com capelo.
      gl.fillStyle = this._c(P.parede);
      gl.beginPath();
      gl.moveTo(bx - tw / 2, by);
      gl.lineTo(bx - tw * 0.38, by - th);
      gl.lineTo(bx + tw * 0.38, by - th);
      gl.lineTo(bx + tw / 2, by);
      gl.closePath();
      gl.fill();
      gl.fillStyle = this._c(P.telhado);
      gl.beginPath();
      gl.moveTo(bx - tw * 0.45, by - th);
      gl.quadraticCurveTo(bx, by - th - tw * 0.55, bx + tw * 0.45, by - th);
      gl.closePath();
      gl.fill();
      gl.fillStyle = this._c(P.porta);
      gl.fillRect(bx - tw * 0.1, by - th * 0.28, tw * 0.2, th * 0.28);
      g0.mill = { x: bx + tw * 0.08, y: by - th - tw * 0.12, r: ch * zmo.h * 0.42 };
    }
    const zc = this.zones.castanheiro;
    if (this.enabled('arvores') && zc) this._tree(gl, X(zc.x + zc.w / 2), Y(zc.y + zc.h), cw * zc.w, ch * zc.h, P.arvore, 'fundo', rnd, this.tm ? 1.15 : 1);

    // ===== Direita: colina da aldeia =====
    const za = this.zones.colinaAldeia;
    if (this.on && za) {
      ridge(gr, X(za.x - 0.05), L.W + 4, Y(za.y + 0.05), L.horizonY, ch * 0.08, this._c(P.colinaTopo), this._c(P.colina), rnd, true);
    }
    // Rio (antes da ponte e da azenha).
    const zr = this.zones.rio;
    if (this.enabled('rio') && zr) {
      const ry0 = Y(zr.y), ry1 = Y(zr.y + zr.h);
      const grad = gr.createLinearGradient(0, ry0, 0, ry1);
      grad.addColorStop(0, this._c(P.agua, 'meio'));
      grad.addColorStop(1, this._c(P.colina, 'meio'));
      gr.fillStyle = grad;
      // Rio a entrar em ponta (vem de trás da colina) e a alargar para a direita.
      const rx0 = X(zr.x), rmid = (ry0 + ry1) / 2;
      gr.beginPath();
      gr.moveTo(rx0, rmid);
      gr.quadraticCurveTo(X(zr.x + zr.w * 0.25), ry0, L.W + 4, ry0 - (ry1 - ry0) * 0.2);
      gr.lineTo(L.W + 4, ry1 + (ry1 - ry0) * 0.2);
      gr.quadraticCurveTo(X(zr.x + zr.w * 0.25), ry1, rx0, rmid);
      gr.closePath();
      gr.fill();
      g0.river = { x0: X(zr.x), x1: L.W, y0: ry0, y1: ry1 };
      this._buildShimmer(Math.ceil(L.W - X(zr.x)), Math.max(4, Math.ceil(ry1 - ry0)));
    }
    // Casario.
    const zh = this.zones.casario;
    if (this.enabled('casario') && zh) {
      const n = Math.max(2, Math.floor(this.el.casario?.casas ?? 4));
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const w = cw * zh.w / n * (0.85 + 0.25 * rnd());
        const cx = X(zh.x + zh.w * u) + (rnd() - 0.5) * w * 0.2;
        const base = Y(zh.y + zh.h) - (i % 2) * ch * 0.04; // umas mais acima na encosta
        const hWall = ch * zh.h * (0.38 + 0.18 * rnd());
        this._house(gr, cx, base, w, hWall, P, i, rnd);
      }
    }
    // Forno (cúpula com boca).
    const zf = this.zones.forno;
    if (this.enabled('forno') && zf) {
      const fx = X(zf.x + zf.w / 2), fy = Y(zf.y + zf.h);
      const fw = cw * zf.w * 0.8, fh = ch * zf.h * 0.62;
      gr.fillStyle = this._c(P.pedra);
      gr.beginPath();
      gr.ellipse(fx, fy, fw / 2, fh, 0, Math.PI, 0);
      gr.closePath();
      gr.fill();
      gr.fillStyle = this._c(P.parede);
      gr.fillRect(fx - fw * 0.55, fy - fh * 0.12, fw * 1.1, fh * 0.12);
      g0.oven = { x: fx + fw * 0.05, y: fy - fh * 0.32, w: fw * 0.32, h: fh * 0.34 };
      gr.fillStyle = '#100805';
      roundRect(gr, g0.oven.x - g0.oven.w / 2, g0.oven.y - g0.oven.h / 2, g0.oven.w, g0.oven.h, g0.oven.w * 0.45);
      this.chimneys.push({ x: fx - fw * 0.2, y: fy - fh * 0.95, k: 0.6 });
    }
    // Fonte.
    const zfo = this.zones.fonte;
    if (this.enabled('fonte') && zfo) {
      const fx = X(zfo.x + zfo.w / 2), fy = Y(zfo.y + zfo.h);
      const w = cw * zfo.w, h = ch * zfo.h;
      gr.fillStyle = this._c(P.pedra, 'meio');
      gr.fillRect(fx - w / 2, fy - h * 0.35, w, h * 0.35); // tanque
      gr.fillRect(fx - w * 0.12, fy - h, w * 0.24, h * 0.65); // pilar
      g0.fountain = { x: fx + w * 0.12, y: fy - h * 0.8, y1: fy - h * 0.35 };
    }
    // Ponte de pedra em arco (por cima do rio).
    const zp = this.zones.ponte;
    if (this.enabled('ponte') && zp) {
      const x0 = X(zp.x), x1 = X(zp.x + zp.w), yTop = Y(zp.y), yBot = Y(zp.y + zp.h);
      gr.fillStyle = this._c(P.pedra, 'meio');
      gr.beginPath();
      gr.moveTo(x0, yBot);
      gr.lineTo(x0 + (x1 - x0) * 0.08, yTop + (yBot - yTop) * 0.25);
      gr.quadraticCurveTo((x0 + x1) / 2, yTop - (yBot - yTop) * 0.25, x1 - (x1 - x0) * 0.08, yTop + (yBot - yTop) * 0.25);
      gr.lineTo(x1, yBot);
      // arco (buraco)
      gr.lineTo(x1 - (x1 - x0) * 0.2, yBot);
      gr.quadraticCurveTo((x0 + x1) / 2, yTop + (yBot - yTop) * 0.05, x0 + (x1 - x0) * 0.2, yBot);
      gr.closePath();
      gr.fill();
      // guarda
      gr.strokeStyle = this._c(P.parede, 'meio');
      gr.lineWidth = Math.max(1.5, ch * 0.008);
      gr.beginPath();
      gr.moveTo(x0 + (x1 - x0) * 0.06, yTop + (yBot - yTop) * 0.2);
      gr.quadraticCurveTo((x0 + x1) / 2, yTop - (yBot - yTop) * 0.32, x1 - (x1 - x0) * 0.06, yTop + (yBot - yTop) * 0.2);
      gr.stroke();
      g0.bridge = { x0, x1, yTop, yBot };
    }
    // Azenha (casa de pedra junto ao rio; roda animada).
    const zz = this.zones.azenha;
    if (this.enabled('azenha') && zz) {
      const x0 = X(zz.x), w = cw * zz.w, yb = Y(zz.y + zz.h) - ch * 0.02, h = ch * zz.h * 0.55;
      gr.fillStyle = this._c(P.pedra, 'meio');
      gr.fillRect(x0 + w * 0.35, yb - h, w * 0.6, h);
      gr.fillStyle = this._c(P.telhado, 'meio');
      gr.beginPath();
      gr.moveTo(x0 + w * 0.3, yb - h);
      gr.lineTo(x0 + w * 0.65, yb - h - h * 0.45);
      gr.lineTo(x0 + w, yb - h);
      gr.closePath();
      gr.fill();
      gr.fillStyle = this._c(P.porta, 'meio');
      gr.fillRect(x0 + w * 0.62, yb - h * 0.55, w * 0.14, h * 0.55);
      g0.wheel = { x: x0 + w * 0.2, y: yb - h * 0.25, r: Math.min(w * 0.22, h * 0.55) };
    }

    // Copas das árvores (animadas; tronco já no canvas).
    // Oliveiras (meio, encosta dos pastores) — desenhadas depois das colinas.
    const zo = this.zones.oliveiras;
    g0.olives = [];
    if (this.enabled('arvores') && zo) {
      for (let i = 0; i < 2; i++) {
        const u = i ? 0.75 : 0.25;
        g0.olives.push({ u: zo.x + zo.w * u, h: ch * zo.h * (i ? 0.75 : 1), w: cw * zo.w * 0.6 });
      }
    }
    // Cores usadas por frame (pré-calculadas: nada de strings novas por frame).
    this.col = {
      vela: this._c(P.vela),
      roda: this._c(P.madeira, 'meio'),
      oliveira: this._c(P.oliveira, 'meio'),
      tronco: this._c(P.madeira, 'meio'),
      janela: (this.theme && this.theme.janela) || '#ffb45c',
    };
    this._wheelPath = wheelPath();
    this._sailPath = sailPath(Math.max(3, Math.floor(this.el.moinho?.velas ?? 6)));
    this._for = L.version;
  }

  _house(g, cx, base, w, hWall, P, i, rnd) {
    const roofH = hWall * 0.55;
    g.fillStyle = this._c(P.parede);
    g.fillRect(cx - w / 2, base - hWall, w, hWall);
    g.fillStyle = this._c(P.telhado);
    g.beginPath();
    g.moveTo(cx - w * 0.58, base - hWall);
    g.lineTo(cx, base - hWall - roofH);
    g.lineTo(cx + w * 0.58, base - hWall);
    g.closePath();
    g.fill();
    // Chaminé.
    const chx = cx + w * (rnd() < 0.5 ? -0.25 : 0.22);
    g.fillStyle = this._c(P.parede);
    g.fillRect(chx - w * 0.05, base - hWall - roofH * 0.95, w * 0.1, roofH * 0.6);
    this.chimneys.push({ x: chx, y: base - hWall - roofH * 0.95, k: 1 });
    // Porta e janelas (as janelas acendem — ver draw).
    g.fillStyle = this._c(P.porta);
    const dx = cx + (i % 2 ? -w * 0.22 : w * 0.18);
    g.fillRect(dx - w * 0.08, base - hWall * 0.55, w * 0.16, hWall * 0.55);
    this.doors.push({ x: dx, y: base, h: hWall });
    const nw = w > hWall * 1.3 ? 2 : 1;
    for (let j = 0; j < nw; j++) {
      const wx = cx + (nw === 1 ? (i % 2 ? w * 0.18 : -w * 0.22) : (j ? w * 0.28 : -w * 0.32));
      const wy = base - hWall * 0.72;
      const ww = w * 0.13, wh = hWall * 0.24;
      g.fillStyle = '#0a0a10';
      g.fillRect(wx - ww / 2, wy - wh / 2, ww, wh);
      this.windows.push({ x: wx, y: wy, w: ww, h: wh, n: this.windows.length % this.winNoise.length, house: i });
    }
  }

  _tree(g, bx, by, w, h, hex, plane, rnd, scale = 1) {
    g.fillStyle = this._c(this._pal().madeira, plane);
    g.fillRect(bx - w * 0.06, by - h * 0.45, w * 0.12, h * 0.45);
    // Copa como sprite (para baloiçar com o vento).
    const S = makeCanvas(w * 1.3 * scale, h * 0.8 * scale);
    const s = S.getContext('2d');
    s.fillStyle = this._c(hex, plane);
    for (let i = 0; i < 9; i++) {
      const x = S.width * (0.25 + 0.5 * rnd());
      const y = S.height * (0.35 + 0.4 * rnd());
      s.beginPath();
      s.arc(x, y, S.width * (0.16 + 0.1 * rnd()), 0, TAU);
      s.fill();
    }
    this.trees.push({ sprite: S, x: bx, y: by - h * 0.4, side: 'left' });
  }

  _buildShimmer(w, h) {
    // Faixas cintilantes pré-desenhadas (reflexos): traços curtos e claros.
    const c = makeCanvas(w * 2, h);
    const g = c.getContext('2d');
    const rnd = mulberry32(this.seed + 4500);
    g.fillStyle = (this.theme && this.theme.reflexo) || '#cfdcff';
    const n = Math.floor(w / 6);
    for (let i = 0; i < n; i++) {
      const x = rnd() * w;
      const y = h * (0.15 + 0.7 * rnd());
      const len = 3 + rnd() * 10;
      g.globalAlpha = 0.25 + 0.6 * rnd();
      g.fillRect(x, y, len, Math.max(1, h * 0.06));
      g.fillRect(x + w, y, len, Math.max(1, h * 0.06)); // cópia para dar a volta
    }
    this.shimmerSprite = c;
    this.shimmerW = w;
  }

  // ---------- desenho ----------

  _offset() {
    const v = this.vida;
    const f = v && v.is('parallax') ? v.planeFactor('longe') : 0;
    this.ox = v ? v.camX * f : 0;
    this.oy = v ? v.camY * f : 0;
  }

  // Vento (para o moinho e as árvores): ângulo das velas e "força" -1..1.
  _wind(t) {
    const angle = (TAU * this.millTurns * t) / this.cycle + this.windVar * this.gust.at(t);
    const force = clamp((this.gust.at(t + 0.6) - this.gust.at(t - 0.6)) * 4, -1, 1);
    this.millAngle = angle;
    this.windForce = force;
  }

  // Antes das colinas dos pastores: tudo menos as oliveiras.
  draw(ctx, t, layout, moon) {
    if (!this.on) return;
    if (this._for !== layout.version) this._build(layout);
    this._offset();
    this._wind(t);
    const g0 = this.geo, ox = this.ox, oy = this.oy;
    ctx.drawImage(this.left, g0.left.x + ox, g0.left.y + oy);
    ctx.drawImage(this.right, g0.right.x + ox, g0.right.y + oy);

    // Copas a baloiçar (fundo).
    for (const tr of this.trees) {
      const sk = 0.05 * this.windForce + 0.015 * Math.sin(t * 0.9 + tr.x);
      ctx.setTransform(1, 0, sk, 1, tr.x + ox - tr.sprite.width / 2 - sk * tr.sprite.height, tr.y + oy - tr.sprite.height);
      ctx.drawImage(tr.sprite, 0, 0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Velas do moinho.
    if (g0.mill) {
      const r = g0.mill.r;
      ctx.fillStyle = this.col.vela;
      const c = Math.cos(this.millAngle) * r, s = Math.sin(this.millAngle) * r;
      ctx.setTransform(c, s, -s, c, g0.mill.x + ox, g0.mill.y + oy);
      ctx.fill(this._sailPath);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    // Rio: reflexos a deslizar e mais fortes onde a lua está por cima.
    if (g0.river && this.shimmerSprite) {
      const R = g0.river;
      const w = this.shimmerW;
      const loops = Math.max(1, Math.round(this.cycle / 40));
      const off = ((loops * w * t) / this.cycle) % w;
      const moonK = moon ? moon.light : 0;
      const base = 0.18 + 0.25 * moonK;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(base * (0.8 + 0.2 * this.shimmer.at(t)), 0, 1);
      ctx.drawImage(this.shimmerSprite, off, 0, w, this.shimmerSprite.height, R.x0 + ox, R.y0 + oy, w, R.y1 - R.y0);
      // Rasto da lua na água.
      if (moonK > 0.05 && moon.x > R.x0 && moon.x < R.x1) {
        const mw = Math.max(8, (R.y1 - R.y0) * 3);
        const sx = clamp(moon.x - R.x0 - mw / 2 + off, 0, this.shimmerSprite.width - mw);
        ctx.globalAlpha = clamp(0.5 * moonK, 0, 1);
        ctx.drawImage(this.shimmerSprite, sx, 0, mw, this.shimmerSprite.height, moon.x - mw / 2 + ox, R.y0 + oy, mw, R.y1 - R.y0);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // Roda da azenha e gotas.
    if (g0.wheel) {
      const W = g0.wheel;
      const a = (TAU * this.wheelTurns * t) / this.cycle;
      const c = Math.cos(a) * W.r, s = Math.sin(a) * W.r;
      ctx.strokeStyle = this.col.roda;
      ctx.lineWidth = 0.12;
      ctx.setTransform(c, s, -s, c, W.x + ox, W.y + oy);
      ctx.stroke(this._wheelPath);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      const d = layout.H / 720 * 4;
      for (const p of this.drops) {
        const tt = t + p.off;
        const age = (tt % p.L) / p.L;
        const j = Math.floor(tt / p.L) % p.count;
        const px = W.x + ox + W.r * (0.6 + 0.4 * hash01(p.salt, j)) * (hash01(p.salt + 1, j) < 0.5 ? -1 : 1) * 0.8;
        const py = W.y + oy - W.r * 0.6 + age * age * W.r * 1.6;
        ctx.globalAlpha = 0.35 * (1 - age);
        ctx.drawImage(this.dropSprite, px - d / 2, py - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // Boca do forno: brasa baixa; mais forte quando a padeira o abre.
    if (g0.oven && this.enabled('forno')) {
      const O = g0.oven;
      const k = (0.22 + 0.6 * this.ovenBoost) * (1 + 0.15 * this.ovenFlicker.at(t));
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(k, 0, 1);
      ctx.fillStyle = this.col.janela;
      ctx.fillRect(O.x - O.w * 0.38 + this.ox, O.y - O.h * 0.3 + this.oy, O.w * 0.76, O.h * 0.7);
      const R = O.w * (2 + 2.5 * this.ovenBoost);
      ctx.globalAlpha = clamp(k * 0.7, 0, 1);
      ctx.drawImage(this.winGlow, O.x - R + this.ox, O.y - R + this.oy, R * 2, R * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // Janelas: luz quente que acende e apaga devagar (nunca pisca).
    if (this.enabled('janelas')) this._drawWindows(ctx, t, layout);
    // Fumo das chaminés.
    if (this.enabled('fumo')) this._drawSmoke(ctx, t, layout);
  }

  // Depois das colinas dos pastores: oliveiras na encosta.
  drawFront(ctx, t, layout, hills) {
    if (!this.on || !this.geo.olives || !this.geo.olives.length) return;
    for (const o of this.geo.olives) {
      const x = layout.px(o.u) + this.ox;
      const y = hills ? hills.surfaceY(x, layout) : layout.horizonY;
      const sk = 0.06 * this.windForce + 0.02 * Math.sin(t * 0.8 + o.u * 10);
      // Tronco torcido + copa (formas largas, legíveis à distância).
      ctx.fillStyle = this.col.tronco;
      ctx.beginPath();
      ctx.moveTo(x - o.w * 0.08, y);
      ctx.quadraticCurveTo(x - o.w * 0.2, y - o.h * 0.3, x - o.w * 0.02, y - o.h * 0.5);
      ctx.lineTo(x + o.w * 0.08, y - o.h * 0.5);
      ctx.quadraticCurveTo(x + o.w * 0.02, y - o.h * 0.25, x + o.w * 0.1, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = this.col.oliveira;
      ctx.setTransform(1, 0, sk, 1, -sk * (y - o.h * 0.45), 0);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(x + (i - 1.5) * o.w * 0.22, y - o.h * (0.62 + 0.12 * (i % 2)), o.w * 0.3, o.h * 0.2, 0, 0, TAU);
        ctx.fill();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  // Quanto está acesa a janela i (0..1). Na anunciação acendem-se todas,
  // uma a uma, e voltam ao normal depois (devagar, sem piscar).
  windowLight(i, t) {
    const n = this.winNoise[i % this.winNoise.length].at(t);
    const thr = Number(this.el.janelas?.limiar ?? 0.05);
    const k = clamp((n - thr) / 0.12, 0, 1);
    let v = k * k * (3 - 2 * k);
    const an = this.nar && this.nar.get('anunciacao');
    if (an) {
      const step = Number(this.el.janelas?.sequenciaSeg ?? 1.6);
      const on = an.start + 2 + i * step;
      const off = an.end + 25 + i * step * 1.5;
      if (t > on && t < off + 4) {
        const a = clamp((t - on) / 3, 0, 1), b = clamp((t - off) / 4, 0, 1);
        v = Math.max(v, (a * a * (3 - 2 * a)) * (1 - b * b * (3 - 2 * b)));
      }
    }
    return v;
  }

  _drawWindows(ctx, t, layout) {
    const I = Number(this.el.janelas?.brilho ?? 0.55);
    const ox = this.ox, oy = this.oy;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.windows.length; i++) {
      const w = this.windows[i];
      const k = this.windowLight(i, t) * I;
      if (k < 0.01) continue;
      ctx.globalAlpha = k;
      ctx.fillStyle = this.col.janela;
      ctx.fillRect(w.x - w.w / 2 + ox, w.y - w.h / 2 + oy, w.w, w.h);
      const R = w.w * 2.6;
      ctx.globalAlpha = k * 0.6;
      ctx.drawImage(this.winGlow, w.x - R + ox, w.y - R + oy, R * 2, R * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  _drawSmoke(ctx, t, layout) {
    if (!this.chimneys.length) return;
    const I = Number(this.el.fumo?.opacidade ?? 0.14);
    const size = layout.ch * 0.05;
    const ox = this.ox, oy = this.oy;
    const drift = 0.6 + 0.4 * this.windForce;
    for (let i = 0; i < this.smoke.length; i++) {
      const p = this.smoke[i];
      const c = this.chimneys[i % this.chimneys.length];
      const tt = t + p.off;
      const age = (tt % p.L) / p.L;
      const r = size * (0.4 + 1.6 * age);
      const x = c.x + ox + age * size * 3 * drift;
      const y = c.y + oy - age * size * 4.5;
      const a = I * c.k * Math.sin(Math.PI * age);
      if (a < 0.005) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(this.smokeSprite, x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }
}

// ---------- auxiliares ----------

function pool(n, a, b, seed, cycle) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const L0 = a + (b - a) * hash01(seed, i);
    const count = Math.max(1, Math.round(cycle / L0));
    out.push({ L: cycle / count, count, off: hash01(seed + 1, i) * L0, salt: seed + 10 + i * 3 });
  }
  return out;
}

// Colina: crista ondulada de x0 a x1 (sobe da esquerda se `rise`).
function ridge(g, x0, x1, crestY, baseY, amp, cTop, cBot, rnd, rise = false) {
  const grad = g.createLinearGradient(0, crestY - amp, 0, baseY);
  grad.addColorStop(0, cTop);
  grad.addColorStop(1, cBot);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(x0, baseY + 2);
  const ph = rnd() * 6;
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = lerp(x0, x1, u);
    let y = crestY - amp * (0.5 + 0.5 * Math.sin(u * 5 + ph)) * (0.6 + 0.4 * Math.sin(u * 2.3 + ph * 2));
    if (rise) {
      const k = Math.min(1, u / 0.3); // nasce no horizonte e sobe em encosta suave
      y = lerp(baseY, y, k * k * (3 - 2 * k));
    }
    else y = lerp(y, baseY - (baseY - crestY) * 0.1, Math.max(0, (u - 0.8) / 0.2)); // desce para a casota
    g.lineTo(x, y);
  }
  g.lineTo(x1, baseY + 2);
  g.closePath();
  g.fill();
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.lineTo(x + w, y + h);
  g.lineTo(x, y + h);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
  g.fill();
}

// Velas triangulares de pano (moinho português), raio 1.
function sailPath(n) {
  const p = new Path2D();
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n;
    const c = Math.cos(a), s = Math.sin(a);
    const c2 = Math.cos(a + 0.42), s2 = Math.sin(a + 0.42);
    p.moveTo(c * 0.08, s * 0.08);
    p.lineTo(c, s);
    p.lineTo(c2 * 0.85, s2 * 0.85);
    p.closePath();
  }
  p.moveTo(0.1, 0);
  p.arc(0, 0, 0.1, 0, TAU);
  return p;
}

// Roda da azenha: aro + raios + pás, raio 1 (desenhada com traço).
function wheelPath() {
  const p = new Path2D();
  p.arc(0, 0, 1, 0, TAU);
  p.moveTo(0.55, 0);
  p.arc(0, 0, 0.55, 0, TAU);
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8;
    p.moveTo(0, 0);
    p.lineTo(Math.cos(a) * 1.18, Math.sin(a) * 1.18);
  }
  return p;
}

