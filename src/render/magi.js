// Realizador dos Reis Magos (Fase 3): liga a procissão dos Magos (camelos +
// Reis) ao momento "reis" da narrativa.
//
//   entrada  a caravana aparece pequena e esbatida ao longe e aproxima-se
//            (Reis montados, camelos com passo pesado, lanternas a balançar);
//   ação     cada Rei desmonta, caminha até junto da casota, ajoelha-se e
//            pousa o presente (ouro a cintilar, incenso em espiral, mirra
//            âmbar); no clímax a manjedoura e o feixe ficam no máximo;
//   saída    levantam-se e voltam aos camelos;
//   retirada montam e a caravana afasta-se e desvanece na distância.
//
// Tudo é função do tempo; as partículas do incenso e as cintilações do ouro
// têm número fixo (sem objetos por frame).

import { clamp, glowSprite, hash01, lerp, makeCanvas, rgba } from '../core/math.js';
import { Flicker, Noise } from '../core/noise.js';
import { figureAnchor } from '../figures/figure.js';

const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const HIDE = -1e5;

export class MagiDirector {
  constructor(narrative, scene, cfg, vida, seed, cycleSeconds, scenes = null, attention = null) {
    this.scenes = scenes; // mini-cenas do grupo 'reis'
    this.attention = attention;
    this._head = [0, 0];
    this._gaze = { rot: 0, sx: 1, lean: 0, ears: 0 };
    this._grp = null;
    this.nar = narrative;
    this.vida = vida;
    this.cfg = scene.magos || {};
    this.fx = (cfg && cfg.efeitosReis) || {};
    const spots = this.cfg.ajoelhar || [];
    this.spots = spots.length ? spots : [{ x: 1.06 }, { x: 1.2 }, { x: 1.34 }];
    this.cycle = cycleSeconds;
    this.kings = null; // ligado na primeira chamada (precisa da procissão)
    this.sparkNoise = [];
    for (let i = 0; i < 8; i++) this.sparkNoise.push(new Noise(seed + 2000 + i, 0.8 + 0.3 * (i % 3), cycleSeconds, 2));
    this.myrrh = new Flicker(seed + 2100, cycleSeconds, 0.4);
    const n = Math.max(0, Math.floor(this.fx.incensoMax ?? 12));
    this.incense = [];
    for (let i = 0; i < n; i++) {
      const L0 = 5 + 3 * hash01(seed + 2200, i);
      const count = Math.max(1, Math.round(cycleSeconds / L0));
      this.incense.push({ L: cycleSeconds / count, count, off: hash01(seed + 2201, i) * L0, salt: seed + 2210 + i * 3 });
    }
    this._sx = 0;
    this._sy = 0;
    this.gifts = []; // estado por Rei para os efeitos (preenchido em apply)
  }

  setTheme(theme) {
    const r = theme.reis || {};
    this.goldGlow = glowSprite(128, r.corOuro || '#ffd36a', [
      [0, 0.8],
      [0.3, 0.35],
      [1, 0],
    ]);
    this.sparkle = sparkleSprite(r.corCintilar || '#fff4c8');
    this.amber = glowSprite(128, r.corMirra || '#ffaa4a', [
      [0, 0.75],
      [0.35, 0.3],
      [1, 0],
    ]);
    this.incenseSprite = glowSprite(64, r.corIncenso || '#c9c2d8', [
      [0, 0.55],
      [0.5, 0.22],
      [1, 0],
    ]);
  }

  _link(proc) {
    const camels = proc.members.filter((m) => m.kind === 'camelo');
    this.kings = proc.members
      .filter((m) => m.kind === 'mago')
      .map((m, i) => ({
        m,
        i,
        camel: camels[Math.min(camels.length - 1, Number(m.cfg.monta ?? i))] || null,
        spot: this.spots[i % this.spots.length],
      }));
    for (const k of this.kings) k.m._king = k;
    this.gifts = this.kings.map(() => ({ on: 0, x: 0, y: 0, s: 1, kind: '', part: null, color: '' }));
  }

  // ---------- tempos ----------

  progress(t) {
    const r = this.nar.get('reis'), q = this.nar.get('retirada');
    if (!r || t < r.start) return 0;
    if (t < r.actStart) return ease((t - r.start) / Math.max(1, r.ent));
    if (!q || t < q.start + 6) return 1; // (montam nos primeiros segundos da retirada)
    if (t < q.actEnd) return 1 - ease((t - q.start - 6) / Math.max(1, q.actEnd - q.start - 6));
    return 0;
  }

  presence(t) {
    const r = this.nar.get('reis'), q = this.nar.get('retirada');
    if (!r || t < r.start) return 0;
    if (t < r.start + r.ent * 0.2) return ease((t - r.start) / (r.ent * 0.2));
    if (q && t >= q.actEnd) return t >= q.end ? 0 : 1 - ease((t - q.actEnd) / Math.max(1, q.sai));
    return 1;
  }

  // Tempos de cada Rei (segundos absolutos do ciclo).
  _times(k) {
    const r = this.nar.get('reis'), q = this.nar.get('retirada');
    const P = r.params;
    const walkGap = Number(P.intervaloReisSeg ?? 18);
    const a = r.actStart;
    const T = {
      dismount: a + 2 + k.i * 1.5,
      walk: a + 6 + k.i * walkGap,
      kneel: a + 12 + k.i * walkGap,
      place: a + 14 + k.i * walkGap,
      rise: r.actEnd + k.i * 1.5,
      back: r.actEnd + 4 + k.i * 1.5,
      mount: q ? q.start + k.i * 1.2 : r.end + 10,
    };
    return T;
  }

  // ---------- poses ----------

  apply(m, t, layout, proc) {
    this._applyMember(m, t, layout, proc);
    // Mini-cenas e olhares: uma vez por frame, depois do último membro.
    if (m === proc.members[proc.members.length - 1]) this._scenesAndGaze(t, layout, proc);
  }

  _scenesAndGaze(t, layout, proc) {
    if (!this._grp) {
      const kings = proc.members.filter((q) => q.kind === 'mago');
      const camels = proc.members.filter((q) => q.kind === 'camelo');
      this._grp = { kings, camels, map: {} };
      kings.forEach((q) => (this._grp.map[q.name] = q.pose));
      camels.forEach((q, i) => (this._grp.map[`camelo${i + 1}`] = q.pose));
      const att = this.attention;
      if (att) {
        this._kid = kings.map((q) => att.id(q.name));
        this._kli = kings.map((q) => att.looker(q.name));
        this._cid = camels.map((q, i) => att.id(`camelo${i + 1}`));
      }
    }
    const G = this._grp;
    if (this.scenes) this.scenes.apply(t, G.map, 'reis');
    const att = this.attention;
    if (!att) return;
    for (let i = 0; i < G.kings.length; i++) {
      const q = G.kings[i];
      const h = figureAnchor(q.fig, 'cabeca', q.pose, q.px, q.py, q.hp, q.flip, this._head);
      att.setPoint(this._kid[i], h[0], h[1], q.visible);
    }
    for (let i = 0; i < G.camels.length; i++) {
      const q = G.camels[i];
      const s = q.hp / q.fig.height;
      att.setPoint(this._cid[i], q.px + (q.flip ? -1 : 1) * 56 * s, q.py - 98 * s, q.visible);
    }
    for (let i = 0; i < G.kings.length; i++) {
      const q = G.kings[i];
      if (!q.visible || this._kli[i] < 0) continue;
      const g = att.solve(this._kli[i], t, att.px[this._kid[i]], att.py[this._kid[i]], q.flip, this._gaze);
      q.pose.cabeca.rot += g.rot;
      q.pose.cabeca.sx *= g.sx;
    }
  }

  _applyMember(m, t, layout, proc) {
    if (!this.kings) this._link(proc);
    if (m.kind !== 'mago') return;
    const k = m._king;
    if (!k || !this.nar.get('reis')) return;
    const T = this._times(k);
    const P = m.pose;
    const body = P._corpo;
    P.presente.dx = 0;
    const g = this.gifts[k.i];
    g.on = 0;

    // Posição montado (na sela do camelo).
    let mountedX = m.px, mountedY = m.py;
    if (k.camel && k.camel.fig.sela) {
      proc.pointOf(k.camel, k.camel.fig.sela, 'manta', [-10, -90]);
      mountedX = proc._lx;
      mountedY = proc._ly;
    }
    const groundY = layout.py(1.0);
    const sideX = k.camel ? k.camel.px - layout.cw * 0.12 : m.px; // ao lado do camelo (lado da casota)
    const spotX = layout.px(Number(k.spot.x ?? 1.1));
    const spotY = layout.py(Number(k.spot.y ?? 1.0));
    const camelH = k.camel ? k.camel.hp : m.hp;

    // Fração "montado" (1 = na sela): desmonta na ação, monta na retirada.
    const down = ease((t - T.dismount) / 3);
    const up = ease((t - T.mount) / 3);
    const mounted = t < T.dismount ? 1 : t < T.mount ? 1 - down : up;
    // Posição no chão: ao lado do camelo → sítio de ajoelhar → volta.
    const goW = ease((t - T.walk) / 6);
    const backW = ease((t - T.back) / 8);
    const gx = lerp(lerp(sideX, spotX, goW), sideX, backW);
    const walking = (t > T.walk && t < T.walk + 6) || (t > T.back && t < T.back + 8);

    // Mistura montado/chão (salto suave ao desmontar).
    const hop = Math.sin(Math.PI * clamp(t < T.mount ? down : up, 0, 1)) * camelH * 0.08;
    m.px = lerp(gx, mountedX, mounted);
    m.py = lerp(groundY, mountedY, mounted) - (mounted > 0 && mounted < 1 ? hop : 0);
    m.hp = lerp(m.hp, camelH * 0.62, mounted);
    m.depth = k.camel ? k.camel.depth : m.depth;
    m.sortY = mounted > 0.5 && k.camel ? k.camel.sortY + 0.001 : m.y + 0.02; // à frente do camelo
    // Virado para a casota (esquerda), para o Menino: a ir, a ajoelhar e,
    // depois de voltarem ao camelo, à espera da retirada (com o ciclo longo
    // são minutos). Só viram costas enquanto caminham de volta ao camelo e
    // quando montam para partir.
    const walkingBack = t > T.back && t < T.back + 8;
    const mounting = t >= T.mount && t < T.mount + 3;
    m.flip = !(walkingBack || mounting);
    if (mounted > 0.5 && k.camel) m.flip = k.camel.flip;
    body.sy = lerp(1, 0.62, mounted); // sentado

    // Andar (pés) quando caminha a pé.
    const step = Math.sin(t * 4.2 + k.i);
    const wamp = walking ? 1 : 0;
    P.pe_tras.dx = (mounted > 0.5 ? 0 : wamp * 4 * step);
    P.pe_frente.dx = (mounted > 0.5 ? 0 : -wamp * 4 * step);

    // Ajoelhar, pousar o presente, adoração, levantar.
    const kneel = ease((t - T.kneel) / 2) * (1 - ease((t - T.rise) / 3));
    if (kneel > 0) {
      body.sy = lerp(body.sy, 0.7, kneel);
      body.rot = lerp(body.rot, 0.16, kneel); // inclina-se para a manjedoura
      P.cabeca.rot = 0.22 * kneel;
    }
    const placing = ease((t - T.place) / 2.5);
    if (t >= T.place && t < T.mount) {
      // Braço desce ao chão e volta; o presente fica no chão.
      const reach = Math.sin(Math.PI * clamp((t - T.place) / 3, 0, 1));
      P.braco.rot += 0.75 * reach;
      if (placing >= 0.5) {
        P.presente.dx = HIDE;
        g.on = 1;
        g.kind = m.fig.presente;
        g.part = m.fig.part('presente');
        const s = m.hp / m.fig.height;
        g.s = s;
        // No chão, à frente do Rei (do lado da casota).
        g.x = spotX - layout.cw * 0.07;
        g.y = spotY;
        g.color = proc.style.colors[g.part.role] || '#d8b04a';
      }
    }
    // Os presentes ficam até meio da retirada e desvanecem.
    const q = this.nar.get('retirada');
    if (g.on && q && t > q.start) g.on = 1 - ease((t - q.start) / ((q.end - q.start) * 0.5));
    if (t >= T.mount && g.on <= 0) P.presente.dx = HIDE;
    if (t >= T.mount) {
      // Depois de pousar, a mão já não leva o presente.
      P.presente.dx = HIDE;
    }
  }

  // ---------- efeitos dos presentes ----------

  after(ctx, t, layout) {
    if (!this.kings) return;
    for (let i = 0; i < this.gifts.length; i++) {
      const g = this.gifts[i];
      if (!g.on || !g.part) continue;
      // Presente pousado (mesma forma e cor do que levava na mão).
      ctx.globalAlpha = g.on;
      ctx.fillStyle = g.color;
      ctx.setTransform(g.s, 0, 0, g.s, g.x - 25 * g.s, g.y + 53 * g.s);
      ctx.fill(g.part.path);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const gy = g.y - 8 * g.s;
      const size = layout.ch * 0.12;
      ctx.globalCompositeOperation = 'lighter';
      if (g.kind === 'ouro') this._gold(ctx, t, g.x, gy, size, g.on);
      else if (g.kind === 'incenso') this._incense(ctx, t, g.x, gy, size, g.on);
      else this._myrrh(ctx, t, g.x, gy, size, g.on);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
  }

  _gold(ctx, t, x, y, size, k) {
    const I = Number(this.fx.ouro ?? 0.8) * k;
    ctx.globalAlpha = clamp(I * 0.6, 0, 1);
    ctx.drawImage(this.goldGlow, x - size, y - size, size * 2, size * 2);
    for (let i = 0; i < this.sparkNoise.length; i++) {
      const a = clamp(this.sparkNoise[i].at(t) * 1.8, 0, 1) * I;
      if (a < 0.03) continue;
      const ang = i * 2.399;
      const r = size * (0.25 + 0.5 * ((i * 0.37) % 1));
      const d = size * (0.3 + 0.25 * a);
      ctx.globalAlpha = a;
      ctx.drawImage(this.sparkle, x + Math.cos(ang) * r - d / 2, y - Math.abs(Math.sin(ang)) * r * 0.8 - d / 2, d, d);
    }
  }

  _incense(ctx, t, x, y, size, k) {
    const I = Number(this.fx.incenso ?? 0.35) * k;
    for (let i = 0; i < this.incense.length; i++) {
      const p = this.incense[i];
      const tt = t + p.off;
      const age = (tt % p.L) / p.L;
      const j = Math.floor(tt / p.L) % p.count;
      // Espiral a subir e a alargar.
      const ang = age * Math.PI * 3 + hash01(p.salt, j) * 6.28;
      const rad = size * (0.1 + 0.45 * age);
      const px = x + Math.cos(ang) * rad;
      const py = y - size * 0.3 - age * size * 3.2;
      const r = size * (0.15 + 0.35 * age);
      const a = I * Math.sin(Math.PI * age);
      if (a < 0.01) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(this.incenseSprite, px - r, py - r, r * 2, r * 2);
    }
  }

  _myrrh(ctx, t, x, y, size, k) {
    const I = Number(this.fx.mirra ?? 0.6) * k * (1 + 0.15 * this.myrrh.at(t));
    const R = size * 1.2;
    ctx.globalAlpha = clamp(I, 0, 1);
    ctx.drawImage(this.amber, x - R, y - R, R * 2, R * 2);
  }
}

// Cintilação: estrela de 4 pontas suave.
function sparkleSprite(hex) {
  const S = 32;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const h = S / 2;
  for (const vertical of [false, true]) {
    const grad = vertical ? g.createLinearGradient(h, 0, h, S) : g.createLinearGradient(0, h, S, h);
    grad.addColorStop(0, rgba(hex, 0));
    grad.addColorStop(0.5, rgba(hex, 1));
    grad.addColorStop(1, rgba(hex, 0));
    g.fillStyle = grad;
    if (vertical) g.fillRect(h - 1.2, 0, 2.4, S);
    else g.fillRect(0, h - 1.2, S, 2.4);
  }
  const rg = g.createRadialGradient(h, h, 0, h, h, h * 0.5);
  rg.addColorStop(0, rgba(hex, 1));
  rg.addColorStop(1, rgba(hex, 0));
  g.fillStyle = rg;
  g.fillRect(0, 0, S, S);
  return c;
}
