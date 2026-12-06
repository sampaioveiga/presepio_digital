// Interior da casota: boi e burro (atrás), brilho da manjedoura e a Sagrada
// Família, com micro-animações.
//
// Sem a "vida" (tecla V ou vida.json), os movimentos são senos simples com
// períodos que dividem a hora (como no marco 2). Com ela:
//   - variacao:      cada figura tem ritmo e amplitude próprios, que derivam;
//   - respiracao:    o corpo sobe e desce ligeiramente;
//   - gestos:        Maria inclina a cabeça, José muda o peso, o burro baixa
//                    a cabeça (eventos mariaInclina, josePeso, burroCabeca);
//   - luz:           o brilho da manjedoura tremeluz com ruído;
//   - luzNasFiguras: a luz pinta as figuras (só as figuras, com
//                    'source-atop' num canvas fora do ecrã), mais do lado do
//                    Menino.
//
// Fase 5: as mini-cenas (core/cenas.js) somam poses a Maria e a José por cima
// das micro-animações, e o Menino é um objeto que pode estar na manjedoura ou
// nos braços de quem o pega (prendido a uma âncora da figura).

import { TAU, glowSprite, hash01, loopFrequency, makeCanvas, scaleColor } from '../core/math.js';
import { Flicker, Wobble, gesture } from '../core/noise.js';
import { BOI, BURRO } from '../figures/animals.js';
import { buildFigure, drawFigure, figureAnchor, figureStyle, makePose, resetPose } from '../figures/figure.js';
import { JOSE, MANJEDOURA, MARIA, MENINO, MENINO_CENTRO } from '../figures/holy-family.js';

// Frequências (rad/s) com períodos que dividem o ciclo; calculadas no
// construtor, porque dependem da duração do ciclo (timeline.json).
let W_GLOW = 0;
let W_MARIA = 0;
let W_JOSE = 0;
let W_MENINO = 0;
let W_RUMINAR = 0;
let W_CAUDA = 0;
let W_BURRO = 0;
let W_ORELHAS = 0;

// 0 → 1 → 0, suave (para gestos).
const bump = (k) => {
  const s = Math.sin(Math.PI * k);
  return s * s;
};

const r = () => ({ rot: 0, dx: 0, dy: 0, sy: 1, sx: 1, kx: 0 });
const BREATHERS = ['maria', 'jose', 'boi', 'burro'];
const LOOKERS = ['maria', 'jose', 'boi', 'burro']; // quem olha (atenção)

export class HolyFamily {
  constructor(scene, events, vida, seed, cycleSeconds, director = null, attention = null) {
    this.director = director; // realizador das mini-cenas (opcional)
    this.attention = attention; // sistema de atenção/olhar (opcional)
    if (attention) {
      // Alvos próprios da casota e quem olha (índices, uma vez).
      this.poi = { menino: attention.id('menino'), porta: attention.id('porta') };
      for (const n of LOOKERS) this.poi[n] = attention.id(n);
      this.lookIdx = LOOKERS.map((n) => attention.looker(n));
      this.gaze = { rot: 0, sx: 1, lean: 0, ears: 0 };
      this._head = [0, 0];
    }
    W_GLOW = loopFrequency(8, cycleSeconds);
    W_MARIA = loopFrequency(14, cycleSeconds);
    W_JOSE = loopFrequency(17, cycleSeconds);
    W_MENINO = loopFrequency(7, cycleSeconds);
    W_RUMINAR = loopFrequency(2.4, cycleSeconds);
    W_CAUDA = loopFrequency(11, cycleSeconds);
    W_BURRO = loopFrequency(13, cycleSeconds);
    W_ORELHAS = loopFrequency(5, cycleSeconds);
    this.vida = vida;
    this.cfg = { ...(scene.animais || {}), ...(scene.sagradaFamilia || {}) };
    this.anim = scene.microAnimacoes || {};
    this.figs = {
      boi: buildFigure(BOI),
      burro: buildFigure(BURRO),
      maria: buildFigure(MARIA),
      jose: buildFigure(JOSE),
      manjedoura: buildFigure(MANJEDOURA),
      menino: buildFigure(MENINO),
    };
    this.behind = ['boi', 'burro'];
    this.front = ['jose', 'maria', 'manjedoura'];
    this.evBoi = events.get('boiCabeca');
    this.evBurro = events.get('burroOrelhas');
    this.evMaria = events.get('menino'); // o Menino brilha e Maria inclina-se
    this.evZurra = events.get('burroZurra');
    this.evAbana = events.get('boiAbana');
    this.evJose = events.get('josePeso');
    this.evBurroCab = events.get('burroCabeca');
    // Poses reutilizadas (sem alocar por frame).
    this.poses = {
      maria: makePose(this.figs.maria),
      jose: makePose(this.figs.jose),
      menino: makePose(this.figs.menino),
      boi: { _corpo: r(), cabeca: r(), cauda: r() },
      burro: { _corpo: r(), cabeca: r(), orelhas: r(), cauda: r() },
    };
    this._p = { x: 0, y: 0, h: 0, flip: false, visible: true };
    // Posição e rotação do Menino neste frame (e pontos auxiliares).
    this.menino = { x: 0, y: 0, rot: 0, visible: true, s: 1, flip: false, h: 0 };
    this._ptA = [0, 0];
    this._ptB = [0, 0];

    // Oscilações orgânicas: cada uma com período próprio (±20 % do base).
    const V = vida.p('variacao');
    const opts = { warp: Number(V.derivaPeriodo ?? 1.2), ampMod: Number(V.derivaAmplitude ?? 0.35) };
    let n = 0;
    const wob = (base) => {
      n++;
      const period = base * (0.8 + 0.4 * hash01(seed + 700, n));
      return new Wobble(seed * 13 + 700 + n * 37, period, cycleSeconds, opts);
    };
    this.wob = {
      maria: wob(14),
      jose: wob(17),
      menino: wob(7),
      ruminar: wob(2.4),
      caudaBoi: wob(11),
      burro: wob(13),
      orelhas: wob(5),
      caudaBurro: wob(9),
    };
    const R = vida.p('respiracao');
    const [pa, pb] = Array.isArray(R.periodoSeg) ? R.periodoSeg : [3.6, 5.2];
    const breath = () => {
      n++;
      return new Wobble(seed * 17 + 900 + n * 41, pa + (pb - pa) * hash01(seed + 900, n), cycleSeconds, {
        warp: 0.6,
        ampMod: 0.25,
      });
    };
    this.breath = { maria: breath(), jose: breath(), boi: breath(), burro: breath() };
    // Oscilação: orgânica (Wobble) ou seno fixo do marco 2. Criada uma vez.
    this._org = false;
    this._t = 0;
    this._osc = (wobble, w, phase) => (this._org ? wobble.at(this._t) : Math.sin(w * this._t + phase));
    this.flicker = new Flicker(seed + 950, cycleSeconds, Number(vida.p('luz').velocidade ?? 1));

    // Canvas da casota para a luz nas figuras.
    this.off = null;
    this.offCtx = null;
    this._offFor = -1;
    this.box = { x: 0, y: 0, w: 0, h: 0 };
    this._glow = { I: 0, R: 0, x: 0, y: 0 };
  }

  setTheme(theme) {
    this.style = figureStyle(theme.figuras || {}, scaleColor);
    this.glowCfg = theme.luzManjedoura || {};
    this.vaporSprite = glowSprite(64, (theme.vapor && theme.vapor.cor) || '#c9d4e6', [
      [0, 0.8],
      [0.5, 0.3],
      [1, 0],
    ]);
    this.glow = glowSprite(256, this.glowCfg.cor || '#ffc76a', [
      [0, 0.85],
      [0.2, 0.5],
      [0.5, 0.15],
      [1, 0],
    ]);
    const L = this.vida.p('luzNasFiguras');
    this.light = glowSprite(256, L.cor || '#ffb45c', [
      [0, 1],
      [0.3, 0.55],
      [0.65, 0.15],
      [1, 0],
    ]);
  }

  _place(name, layout) {
    const p = this.cfg[name] || {};
    const o = this._p;
    o.x = layout.px(p.x ?? 0.5);
    o.y = layout.py(p.y ?? 1);
    o.h = layout.size(p.altura ?? 0.4);
    o.flip = !!p.espelhar;
    o.visible = p.mostrar !== false;
    return o;
  }

  _animate(t) {
    const v = this.vida;
    const A = Number(this.anim.intensidade ?? 1);
    const P = this.poses;
    const W = this.wob;
    resetPose(P.maria);
    resetPose(P.jose);
    resetPose(P.menino);
    const org = v.is('variacao');
    const osc = this._osc;
    this._org = org;
    this._t = t;

    P.maria.cabeca.rot = A * 0.05 * osc(W.maria, W_MARIA, 0);
    P.jose.cabeca.rot = A * 0.04 * osc(W.jose, W_JOSE, 1.3);
    P.menino.cabeca.dx = A * 0.8 * osc(W.menino, W_MENINO, 0);

    // Boi: rumina e de vez em quando levanta a cabeça para a estrela.
    let boiHead = A * 0.015 * osc(W.ruminar, W_RUMINAR, 0);
    const kb = this.evBoi.at(t);
    if (kb >= 0) boiHead -= 0.28 * (org ? gesture(kb, 0.35, 0.35, 0.08) : bump(kb));
    P.boi.cabeca.rot = boiHead;
    P.boi.cauda.rot = A * 0.12 * osc(W.caudaBoi, W_CAUDA, 0);
    // (a atenção soma o olhar por cima, em _look)
    P.boi._corpo.kx = 0; P.boi.cabeca.sx = 1;
    P.burro._corpo.kx = 0; P.burro.cabeca.sx = 1;

    // Burro: cabeça lenta; orelhas com um tremor ocasional.
    P.burro.cabeca.rot = A * 0.03 * osc(W.burro, W_BURRO, 0);
    let ears = A * 0.04 * osc(W.orelhas, W_ORELHAS, 0);
    const ko = this.evBurro.at(t);
    if (ko >= 0) ears += 0.3 * Math.sin(ko * TAU * 3) * bump(ko);
    P.burro.orelhas.rot = ears;
    P.burro.cauda.rot = A * 0.1 * osc(W.caudaBurro, W_CAUDA, 2);

    // Respiração: o corpo "cresce" ligeiramente a partir dos pés.
    const breathOn = v.is('respiracao');
    const bA = breathOn ? A * Number(v.p('respiracao').amplitude ?? 0.012) : 0;
    for (const name of BREATHERS) {
      const c = P[name]._corpo;
      c.sy = breathOn ? 1 + bA * (0.5 + 0.5 * this.breath[name].at(t)) : 1;
      c.rot = 0;
      c.dx = 0;
    }

    // Gestos ocasionais (fase 1).
    if (v.is('gestos')) {
      const G = v.p('gestos');
      const ex = Number(G.excesso ?? 0.12);
      const km = this.evMaria.at(t);
      if (km >= 0) P.maria.cabeca.rot += Number(G.inclinacaoMaria ?? 0.16) * gesture(km, 0.3, 0.3, ex);
      const kj = this.evJose.at(t);
      if (kj >= 0) {
        const side = this.evJose.r1 < 0.5 ? -1 : 1;
        const g = gesture(kj, 0.35, 0.35, ex) * side;
        P.jose._corpo.rot = Number(G.pesoJose ?? 0.03) * g;
        P.jose._corpo.dx = 1.5 * g;
      }
      const kc = this.evBurroCab.at(t);
      if (kc >= 0) P.burro.cabeca.rot += Number(G.cabecaBurro ?? 0.22) * gesture(kc, 0.3, 0.3, ex);
    }

    // Eventos de ambiente (agenda): o burro "zurra" (cabeça para cima, sem
    // som), o boi abana a cabeça, o Menino brilha mais (ver draw).
    const kz = this.evZurra.at(t);
    if (kz >= 0) {
      const g = gesture(kz, 0.25, 0.35, 0.1);
      P.burro.cabeca.rot -= 0.5 * g;
      P.burro.orelhas.rot -= 0.35 * g;
      P.burro._corpo.sy += 0.01 * g * Math.sin(kz * 40); // pequeno tremor do "zurro"
    }
    const ka = this.evAbana.at(t);
    if (ka >= 0) P.boi.cabeca.rot += 0.14 * Math.sin(ka * Math.PI * 6) * bump(ka);
  }

  _drawList(ctx, list, layout) {
    for (const name of list) {
      const p = this._place(name, layout);
      if (!p.visible) continue;
      drawFigure(ctx, this.figs[name], this.style, p.x, p.y, p.h, p.flip, this.poses[name] || null);
    }
  }

  // Ponto (px) onde está a âncora `anchor` de `holder` neste frame. A
  // manjedoura é o titular por omissão (o Menino deitado).
  _holderPoint(holder, anchor, layout, restX, restY, out) {
    const fig = this.figs[holder];
    if (!fig || holder === 'manjedoura') {
      out[0] = restX;
      out[1] = restY;
      return out;
    }
    const p = this._place(holder, layout);
    return figureAnchor(fig, anchor, this.poses[holder], p.x, p.y, p.h, p.flip, out);
  }

  // Onde está o Menino neste frame: na manjedoura ou a caminho/nas mãos de
  // quem o pega (interpola entre as âncoras do titular anterior e do novo).
  _placeMenino(layout) {
    const m = this._place('manjedoura', layout);
    const s = m.h / this.figs.manjedoura.height;
    const sg = m.flip ? -1 : 1;
    const M = this.menino;
    M.s = s;
    M.h = m.h;
    M.flip = m.flip;
    M.visible = m.visible;
    const restX = m.x + MENINO_CENTRO[0] * s * sg;
    const restY = m.y + MENINO_CENTRO[1] * s;
    const st = this.director ? this.director.prop('menino') : null;
    M.rot = 0;
    if (!st || !st.active) {
      M.x = restX;
      M.y = restY;
      return;
    }
    const A = this._holderPoint(st.fromHolder, st.fromAnchor, layout, restX, restY, this._ptA);
    const B = this._holderPoint(st.toHolder, st.toAnchor, layout, restX, restY, this._ptB);
    M.x = A[0] + (B[0] - A[0]) * st.k;
    M.y = A[1] + (B[1] - A[1]) * st.k;
    M.rot = (st.fromRot + (st.toRot - st.fromRot) * st.k) * sg;
  }

  // Atenção: regista os alvos da casota (Menino, porta, cabeças) e põe a cabeça
  // de cada personagem a olhar para o alvo do momento (depois das poses do
  // corpo, para a cabeça sair da posição final do corpo).
  _look(t, layout) {
    const att = this.attention;
    const P = this.poi;
    att.setPoint(P.menino, this.menino.x, this.menino.y, this.menino.visible);
    // Porta: a primeira abertura da calibração (ou o lado direito da casota).
    const op = layout.openPx && layout.openPx.length ? layout.openPx[0] : null;
    att.setPoint(P.porta, op ? op.cx : layout.px(0.97), op ? op.cy : layout.py(0.75), true);
    for (let i = 0; i < LOOKERS.length; i++) {
      const name = LOOKERS[i];
      const p = this._place(name, layout);
      const h = figureAnchor(this.figs[name], 'cabeca', this.poses[name], p.x, p.y, p.h, p.flip, this._head);
      att.setPoint(P[name], h[0], h[1], p.visible);
    }
    for (let i = 0; i < LOOKERS.length; i++) {
      const name = LOOKERS[i];
      const p = this._place(name, layout);
      const pose = this.poses[name];
      const hx = att.px[P[name]], hy = att.py[P[name]];
      const g = att.solve(this.lookIdx[i], t, hx, hy, p.flip, this.gaze);
      if (pose.cabeca) {
        pose.cabeca.rot += g.rot;
        pose.cabeca.sx *= g.sx;
      }
      if (pose._corpo) pose._corpo.kx += g.lean;
      if (pose.orelhas) pose.orelhas.rot += g.ears;
    }
  }

  // Bafo do boi e do burro: sopros que saem do focinho e sobem para o Menino.
  // Função pura do tempo da cena: o sopro j nasce em (tau - idade) e só existe
  // se esse instante estava dentro da janela de emissão.
  _drawVapor(ctx, layout) {
    const D = this.director;
    if (!D || !this.vaporSprite || !D.steam.length) return;
    const V = D.vapor;
    const period = Math.max(0.2, Number(V.periodoSeg ?? 1.1));
    const life = Math.max(period, Number(V.vidaSeg ?? 3.6));
    const n = Math.ceil(life / period);
    const maxA = Number(V.alfa ?? 0.3);
    const size = layout.size(Number(V.tamanho ?? 0.06));
    for (let i = 0; i < D.steam.length; i++) {
      const rec = D.steam[i];
      if (!rec.on) continue;
      const name = rec.actor;
      const fig = this.figs[name];
      if (!fig) continue;
      const p = this._place(name, layout);
      if (!p.visible) continue;
      const mz = figureAnchor(fig, 'focinho', this.poses[name], p.x, p.y, p.h, p.flip, this._ptA);
      const ox = mz[0], oy = mz[1];
      const tx = this.menino.x, ty = this.menino.y;
      const seed = name === 'boi' ? 0 : 3;
      for (let j = 0; j < n; j++) {
        // idade do sopro j (período `life` por sopro, desfasados de `period`).
        const u0 = (rec.tau - j * period) / life;
        const cyc = Math.floor(u0);
        const u = u0 - cyc;
        const birth = rec.tau - u * life;
        if (birth < rec.a || birth > rec.b) continue;
        const e = Math.sin(Math.PI * u);
        const drift = 0.55 * u;
        const w = Math.sin((cyc * 7 + j * 3 + seed) * 1.7 + u * 5) * size * 0.25;
        const x = ox + (tx - ox) * drift + w;
        const y = oy + (ty - oy) * drift - u * size * 1.6;
        const R = size * (0.6 + 0.9 * u);
        ctx.globalAlpha = maxA * e * e;
        ctx.drawImage(this.vaporSprite, x - R, y - R, R * 2, R * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  _drawMenino(ctx) {
    const M = this.menino;
    if (!M.visible) return;
    const sg = M.flip ? -1 : 1;
    ctx.save();
    ctx.translate(M.x, M.y);
    if (M.rot) ctx.rotate(M.rot);
    drawFigure(ctx, this.figs.menino, this.style, -MENINO_CENTRO[0] * M.s * sg, -MENINO_CENTRO[1] * M.s, M.h, M.flip, this.poses.menino);
    ctx.restore();
  }

  // Caixa (em píxeis) que contém a casota e os animais que saem dela.
  _ensureOffscreen(layout) {
    if (this._offFor === layout.version && this.off) return;
    const b = this.box;
    const x0 = Math.max(0, Math.floor(layout.cx - layout.cw * 0.7));
    const x1 = Math.min(layout.W, Math.ceil(layout.cx + layout.cw * 1.7));
    const y0 = Math.max(0, Math.floor(layout.cy - layout.ch * 0.1));
    const y1 = Math.min(layout.H, Math.ceil(layout.cy + layout.ch * 1.08));
    b.x = x0;
    b.y = y0;
    b.w = Math.max(1, x1 - x0);
    b.h = Math.max(1, y1 - y0);
    this.off = makeCanvas(b.w, b.h);
    this.offCtx = this.off.getContext('2d');
    this._offFor = layout.version;
  }

  // Luz que derrama pelas aberturas da casota (porta/janelas da calibração)
  // para a parede à volta: só FORA da máscara, com o tremeluzir da manjedoura.
  drawSpill(ctx, layout, cfg) {
    const c = cfg || {};
    if (c.ativo === false || !layout.openPx || !layout.openPx.length) return;
    const I = (this.lastI || 0) * Number(c.intensidade ?? 0.45);
    if (I <= 0.005) return;
    ctx.save();
    layout.clipOutside(ctx);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, I);
    const k = Number(c.alcance ?? 2.2);
    for (const o of layout.openPx) {
      const R = Math.max(8, o.size * k);
      ctx.drawImage(this.glow, o.cx - R, o.cy - R, R * 2, R * 2);
    }
    ctx.restore();
  }

  _drawGlow(target) {
    const { I, R, x, y } = this._glow;
    const v = this.vida;
    if (I <= 0.001) return;
    target.globalCompositeOperation = 'lighter';
    target.globalAlpha = Math.min(1, I);
    target.drawImage(this.glow, x - R, y - R, R * 2, R * 2);
    if (v.is('brilhoLargo')) {
      const bl = v.p('brilhoLargo');
      const RW = R * Number(bl.raio ?? 2.4) * 0.8;
      target.globalAlpha = Math.min(1, I * Number(bl.intensidade ?? 0.35) * 0.7);
      target.drawImage(this.glow, x - RW, y - RW, RW * 2, RW * 2);
    }
    target.globalAlpha = 1;
    target.globalCompositeOperation = 'source-over';
  }

  draw(ctx, t, glowIntensity, layout) {
    const v = this.vida;
    this._animate(t);
    if (this.attention) this.attention.beginFrame();
    if (this.director) this.director.apply(t, this.poses);
    this._placeMenino(layout);
    if (this.attention) this._look(t, layout);

    // Brilho da manjedoura (acompanha o Menino, esteja onde estiver).
    const bx = this.menino.x;
    const by = this.menino.y;
    const flickOn = v.is('luz');
    const fl = flickOn ? 1 + Number(v.p('luz').tremeluzir ?? 0.09) * this.flicker.at(t) : 1 + 0.06 * Math.sin(W_GLOW * t);
    const km = this.evMaria.at(t);
    const boost = (km >= 0 ? 1 + 0.45 * gesture(km, 0.3, 0.35, 0) : 1) + (this.director ? this.director.glow * 0.3 : 0);
    const I = glowIntensity * Number(this.glowCfg.brilho ?? 1) * fl * boost;
    const R = layout.size(this.glowCfg.raio ?? 0.5);
    this.lastI = I; // (para a luz que sai pelas aberturas da casota)

    const gl = this._glow;
    gl.I = I;
    gl.R = R;
    gl.x = bx;
    gl.y = by;

    if (!v.is('luzNasFiguras')) {
      // Como no marco 2: animais, brilho, família.
      this._drawList(ctx, this.behind, layout);
      this._drawGlow(ctx);
      this._drawList(ctx, this.front, layout);
      this._drawMenino(ctx);
      this._drawVapor(ctx, layout);
      return;
    }

    // Figuras num canvas próprio; a luz só pinta onde há figura.
    this._ensureOffscreen(layout);
    const g = this.offCtx;
    const b = this.box;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, b.w, b.h);
    g.setTransform(1, 0, 0, 1, -b.x, -b.y);
    this._drawList(g, this.behind, layout);
    this._drawList(g, this.front, layout);
    this._drawMenino(g);

    const L = v.p('luzNasFiguras');
    const LI = glowIntensity * Number(L.intensidade ?? 0.5) * fl * boost;
    if (LI > 0.001) {
      const LR = layout.size(Number(L.raio ?? 0.75));
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = Math.min(1, LI);
      g.drawImage(this.light, bx - LR, by - LR, LR * 2, LR * 2);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    g.setTransform(1, 0, 0, 1, 0, 0);

    this._drawGlow(ctx);
    ctx.drawImage(this.off, b.x, b.y);
    this._drawVapor(ctx, layout);
  }
}
