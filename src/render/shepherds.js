// Realizador dos pastores (Fase 3): liga a procissão dos pastores à
// narrativa e desenha a fogueira.
//
//   colinas     aparecem ao longe, nas colinas, a dormitar (fade-in);
//   anunciacao  acordam com sobressalto, erguem os braços / protegem os
//               olhos, depois acalmam a olhar para o anjo;
//   caminhada   descem das colinas até junto da casota;
//   fogueira    um acende a fogueira; aquece as mãos, outro toca flauta
//               (notas luminosas), outro senta-se; as ovelhas deitam-se;
//               no fim o fogo baixa e fica a fumegar;
//   retirada    voltam às colinas e desvanecem.
//
// Fogo, faúlhas, fumo e notas são "partículas" com número máximo fixo e
// posição calculada a partir do tempo (vidas que dividem o ciclo): não se
// criam objetos por frame e a emenda continua invisível.

import { clamp, glowSprite, hash01, lerp, makeCanvas, rgba, scaleColor } from '../core/math.js';
import { Flicker, Noise, gesture } from '../core/noise.js';
import { figureAnchor } from '../figures/figure.js';

const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const bump = (k) => (k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * k) ** 2);
const HIDE = -1e5;

// Pool de partículas periódicas: cada uma tem uma vida que divide o ciclo.
function makePool(n, lifeA, lifeB, seed, cycle) {
  const pool = [];
  for (let i = 0; i < n; i++) {
    const L0 = lifeA + (lifeB - lifeA) * hash01(seed, i);
    const count = Math.max(1, Math.round(cycle / L0));
    const L = cycle / count;
    pool.push({ L, count, off: hash01(seed + 1, i) * L, salt: seed + 10 + i * 5 });
  }
  return pool;
}

export class ShepherdDirector {
  constructor(narrative, scene, cfg, vida, events, seed, cycleSeconds, scenes = null, attention = null) {
    this.scenes = scenes; // realizador das mini-cenas (grupo 'pastores')
    this.attention = attention;
    this._last = null;
    this._head = [0, 0];
    this._gaze = { rot: 0, sx: 1, lean: 0, ears: 0 };
    this._shep = null; // pastores e atenção (ligados à primeira chamada)
    this.nar = narrative;
    this.vida = vida;
    this.fireCfg = scene.fogueira || {};
    this.fx = (cfg && cfg.efeitos) || {};
    this.cycle = cycleSeconds;
    this.evDogRun = events.get('caoCorre');
    this.evLamb = events.get('cordeiroFujao');
    this.evHerd = events.get('caoJunta');
    this._lamb = null; // ovelha mais pequena (o "cordeiro") e a mãe (a mais próxima)
    this._mother = null;
    this._flockX = 0;
    const F = this.fx;
    this.sparks = makePool(Math.max(0, Math.floor(F.faulhasMax ?? 22)), 1.2, 2.4, seed + 1100, cycleSeconds);
    this.smoke = makePool(Math.max(0, Math.floor(F.fumoMax ?? 9)), 7, 11, seed + 1200, cycleSeconds);
    this.notes = makePool(Math.max(0, Math.floor(F.notasMax ?? 7)), 3, 4.5, seed + 1300, cycleSeconds);
    this.tongues = [];
    for (let i = 0; i < 5; i++) {
      this.tongues.push({
        h: new Noise(seed + 1400 + i * 3, 0.35 + 0.15 * i, cycleSeconds, 2),
        sway: new Noise(seed + 1401 + i * 3, 0.9, cycleSeconds, 2),
        dx: (i - 2) * 0.17,
        w: i === 2 ? 0.5 : 0.36,
        hh: i === 2 ? 1 : 0.62 + 0.12 * Math.abs(i - 2),
      });
    }
    this.flicker = new Flicker(seed + 1500, cycleSeconds, 1.3);
    this.off = null;
    this.offCtx = null;
    this._offFor = -1;
    this.box = { x: 0, y: 0, w: 0, h: 0 };
    this.fireX = 0;
    this.fireY = 0;
    this.fireCfgSize = 0;
    this.level = 0;
    this.smokeLevel = 0;
    this.light = 0;
    this._fl = 1;
    this.flutePlaying = 0;
    this._tipX = 0;
    this._tipY = 0;
    this.logs = new Path2D('M -1 -0.12 L 1 0.1 L 0.95 0.22 L -1.05 0 Z M 1 -0.12 L -1 0.1 L -0.95 0.22 L 1.05 0 Z M -0.85 0.12 L 0.85 0.12 L 0.85 0.24 L -0.85 0.24 Z');
    this.note = new Path2D(
      'M -0.35 0.55 A 0.32 0.24 -0.4 1 0 0.25 0.5 L 0.25 -0.6 C 0.5 -0.45 0.7 -0.3 0.6 0 C 0.75 -0.35 0.55 -0.6 0.18 -0.85 L 0.12 -0.85 L 0.12 0.35 A 0.32 0.24 0 0 0 -0.35 0.55 Z',
    );
  }

  setTheme(theme) {
    const fogo = theme.fogueira || {};
    this.flame = flameSprite(fogo.corChama || '#ffb347', fogo.corNucleo || '#fff1c0');
    this.glow = glowSprite(256, fogo.corLuz || '#ff9a40', [
      [0, 0.8],
      [0.2, 0.45],
      [0.55, 0.12],
      [1, 0],
    ]);
    this.lightSprite = glowSprite(256, fogo.corLuz || '#ff9a40', [
      [0, 1],
      [0.3, 0.55],
      [0.7, 0.12],
      [1, 0],
    ]);
    this.spark = glowSprite(32, fogo.corFaulha || '#ffc060', [
      [0, 1],
      [0.3, 0.6],
      [1, 0],
    ]);
    this.smokeSprite = glowSprite(64, fogo.corFumo || '#8d93a0', [
      [0, 0.5],
      [0.5, 0.22],
      [1, 0],
    ]);
    this.logColor = scaleColor((theme.figuras?.cores || {}).madeira || '#5a3a1e', 0.6);
    this.noteColor = fogo.corNotas || '#ffe9b0';
  }

  // ---------- tempos ----------

  progress(t) {
    const c = this.nar.get('caminhada'), r = this.nar.get('retirada');
    if (!c || t < c.start) return 0;
    if (t < c.end) return ease((t - c.start) / (c.end - c.start));
    if (!r || t < r.start) return 1;
    if (t < r.actEnd) return 1 - ease((t - r.start) / Math.max(1, r.actEnd - r.start));
    return 0;
  }

  presence(t) {
    this.flutePlaying = 0; // (é o primeiro a ser chamado em cada frame)
    const c = this.nar.get('colinas'), r = this.nar.get('retirada');
    if (!c || t < c.start) return 0;
    if (t < c.actStart) return ease((t - c.start) / Math.max(1, c.ent));
    if (r && t >= r.actEnd) return t >= r.end ? 0 : 1 - ease((t - r.actEnd) / Math.max(1, r.sai));
    return 1;
  }

  // Nível do fogo (0..1) e do fumo.
  _fireLevels(t) {
    const f = this.nar.get('fogueira'), r = this.nar.get('retirada');
    const ember = Number(this.fx.brasas ?? 0.18);
    let L = 0, S = 0;
    if (f && t >= f.start) {
      if (t < f.actStart) L = ease((t - f.start) / Math.max(1, f.ent));
      else if (t < f.actEnd) L = 1;
      else if (t < f.end) L = lerp(1, ember, ease((t - f.actEnd) / Math.max(1, f.sai)));
      else L = ember;
      S = 0.35 + 0.65 * (1 - L); // mais fumo quando baixa
      if (r && t >= r.start) {
        const k = (t - r.start) / Math.max(1, r.end - r.start);
        L *= 1 - ease(k / 0.4);
        S *= 1 - ease(k);
      }
      if (L < 0.003) L = 0;
    }
    this.level = L;
    this.smokeLevel = S;
  }

  // ---------- poses ----------

  _linkFlock(proc, layout) {
    const sheep = proc.members.filter((q) => q.kind === 'ovelha');
    if (!sheep.length) return;
    this._lamb = sheep.reduce((a, b) => (b.h < a.h ? b : a));
    let best = null, bd = Infinity;
    for (const q of sheep) {
      if (q === this._lamb) continue;
      const d = Math.abs(q.x - this._lamb.x);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    this._mother = best;
  }

  apply(m, t, layout, proc) {
    if (this._lamb === null) this._linkFlock(proc, layout);
    const nar = this.nar;
    const P = m.pose;
    const body = P._corpo;
    const idx = proc.members.indexOf(m);
    const an = nar.get('anunciacao');
    const fg = nar.get('fogueira');
    if (P.flauta) P.flauta.dx = HIDE;

    // 1) Dormir (antes da anunciação) e acordar (sobressalto, braços, calma).
    if (an && t < an.end + 5) {
      const d = idx * 1.4; // acordam um a um
      const wakeAt = an.actStart + d;
      const wk = ease((t - wakeAt) / 2.5);
      const startle = bump((t - wakeAt) / 1.6);
      if (wk < 1 || startle > 0) {
        if (m.kind === 'pastor') {
          body.sy = lerp(0.62, 1, wk) + 0.05 * startle;
          P.cabeca.rot = lerp(0.35, -0.2, wk);
        } else {
          body.sy = lerp(m.kind === 'cao' ? 0.62 : 0.74, 1, wk);
          if (P.cabeca) P.cabeca.rot = lerp(0.3, -0.1, wk);
        }
      }
      if (m.kind === 'pastor' && t >= wakeAt) {
        // Braços: erguidos / a proteger os olhos, depois descem (calma).
        const g = gesture((t - wakeAt - 0.6) / 22, 0.15, 0.4, 0.15);
        if (m.name === 'pastor1') P.braco.rot += -1.25 * g;
        else if (m.name === 'pastor2') P.braco.rot += -1.75 * g;
        else body.rot = -0.07 * g; // com o cordeiro: inclina-se para trás
        if (t > wakeAt + 3) P.cabeca.rot = lerp(-0.2, -0.08, ease((t - wakeAt - 3) / 20));
      }
    }

    // 2) Fogueira: gestos à volta do fogo enquanto estão no lugar.
    if (fg && t >= fg.start && this.progress(t) >= 0.999) {
      const into = ease((t - fg.start) / 6);
      const out = ease((t - (fg.end + 20)) / 6); // depois de o fogo baixar, ficam de pé
      const w = into * (1 - out);
      if (w > 0) {
        const fx = this.fireX;
        if (m.name === 'pastor1') {
          m.flip = fx < m.px; // vira-se para o fogo e inclina-se para ele
          P.braco.rot += 0.22 * w + 0.04 * w * Math.sin(t * 1.3 + idx);
          body.rot += 0.07 * w;
        } else if (m.name === 'pastor2') {
          m.flip = fx < m.px;
          body.sy = lerp(1, 0.74, w); // sentado
        } else if (m.name === 'pastor3') {
          // Toca flauta durante a ação da fogueira.
          const play = t >= fg.actStart && t < fg.actEnd ? ease((t - fg.actStart) / 3) * (1 - ease((t - fg.actEnd + 3) / 3)) : 0;
          this.flutePlaying = play;
          if (play > 0.05) {
            P.flauta.dx = 0;
            P.braco.rot += 0.04 * Math.sin(t * 2.1);
            P.cabeca.rot = 0.04 * Math.sin(t * 1.05) * play;
            proc.pointOf(m, m.fig.flauta, 'braco', [2, -68]);
            this._tipX = proc._lx;
            this._tipY = proc._ly;
          }
        } else if (m.kind === 'ovelha') {
          const lie = ease((t - fg.actStart - idx * 3) / 4) * (1 - out);
          body.sy = lerp(1, 0.78, lie);
          if (P.cabeca) P.cabeca.rot += 0.18 * lie;
        } else if (m.kind === 'cao' && this.evDogRun.at(t) < 0) {
          const lie = ease((t - fg.actStart - 8) / 3) * (1 - out);
          body.sy = lerp(1, 0.66, lie);
        }
      }
    }
    this.ambient(m, t, layout, proc);
    // Mini-cenas dos pastores e olhares (uma vez por frame, no primeiro membro).
    // (no último pastor, para as poses de todos já estarem calculadas)
    if (m.kind === 'pastor' && m === this._lastShep(proc)) this._scenesAndGaze(t, layout, proc);
  }

  _lastShep(proc) {
    if (!this._last) {
      for (const q of proc.members) if (q.kind === 'pastor') this._last = q;
    }
    return this._last;
  }

  // Aplica as mini-cenas do grupo 'pastores' e o olhar dos pastores.
  _scenesAndGaze(t, layout, proc) {
    if (!this._shep) {
      this._shep = proc.members.filter((q) => q.kind === 'pastor');
      this._poseMap = {};
      for (const q of this._shep) this._poseMap[q.name] = q.pose;
      const att = this.attention;
      if (att) {
        this._ids = this._shep.map((q) => att.id(q.name));
        this._li = this._shep.map((q) => att.looker(q.name));
        this._pFire = att.id('fogueira');
        this._pSheep = att.id('ovelha');
        this._pDog = att.id('cao');
        this._sheep = proc.members.find((q) => q.kind === 'ovelha') || null;
        this._dog = proc.members.find((q) => q.kind === 'cao') || null;
      }
    }
    if (this.scenes) this.scenes.apply(t, this._poseMap, 'pastores');
    const att = this.attention;
    if (!att) return;
    const S = this._shep;
    for (let i = 0; i < S.length; i++) {
      const q = S[i];
      const h = figureAnchor(q.fig, 'cabeca', q.pose, q.px, q.py, q.hp, q.flip, this._head);
      att.setPoint(this._ids[i], h[0], h[1], q.visible);
    }
    att.setPoint(this._pFire, this.fireX, this.fireY - this.fireCfgSize * 0.4, this.level > 0.05);
    const sh = this._sheep, dg = this._dog;
    att.setPoint(this._pSheep, sh ? sh.px : 0, sh ? sh.py - sh.hp * 0.5 : 0, !!sh && sh.visible);
    att.setPoint(this._pDog, dg ? dg.px : 0, dg ? dg.py - dg.hp * 0.5 : 0, !!dg && dg.visible);
    for (let i = 0; i < S.length; i++) {
      const q = S[i];
      if (!q.visible || this._li[i] < 0) continue;
      const g = att.solve(this._li[i], t, att.px[this._ids[i]], att.py[this._ids[i]], q.flip, this._gaze);
      q.pose.cabeca.rot += g.rot;
      q.pose.cabeca.sx *= g.sx;
      q.pose._corpo.kx += g.lean;
    }
  }

  // Eventos de ambiente do rebanho (agenda): cordeiro fujão e cão a juntar.
  ambient(m, t, layout, proc) {
    if (this.progress(t) < 0.999) return;
    const P = m.pose;
    const body = P._corpo;
    // Cordeiro fujão: afasta-se aos saltinhos, a mãe olha, ele volta.
    const kl = this.evLamb.at(t);
    if (kl >= 0 && this._lamb) {
      if (m === this._lamb) {
        // Nunca sai do ecrã: se não houver espaço à esquerda, foge menos.
        const range = Math.max(0, Math.min(layout.cw * (0.18 + 0.1 * this.evLamb.r1), m.px - m.hp * 0.9));
        const out = Math.sin(Math.PI * kl); // 0 → 1 → 0
        m.px -= range * out; // para fora (lado das colinas)
        const hops = Math.abs(Math.sin(kl * Math.PI * 9));
        m.py -= hops * m.hp * 0.12 * Math.min(1, out * 4);
        m.flip = kl < 0.5; // vai para a esquerda, volta para a direita
        body.sy = 1;
        P.pata1.rot = P.pata4.rot = 0.4 * hops;
        P.pata2.rot = P.pata3.rot = -0.4 * hops;
        P.cabeca.rot = -0.1;
      } else if (m === this._mother) {
        const look = Math.min(1, Math.sin(Math.PI * kl) * 3);
        m.flip = this._lamb.px < m.px ? look > 0.3 : false;
        body.sy = Math.max(body.sy, lerp(body.sy, 1, look));
        P.cabeca.rot = -0.18 * look;
      }
    }
    // Cão: dá uma volta ao rebanho para o juntar e depois deita-se.
    const kh = this.evHerd.at(t);
    if (kh >= 0 && m.kind === 'cao') {
      let cx = 0, n = 0;
      for (const q of proc.members) if (q.kind === 'ovelha') { cx += q.px; n++; }
      cx = n ? cx / n : m.px;
      const run = Math.min(1, kh / 0.72);
      const th = Math.PI * 2 * ease(run);
      const home = m.px;
      if (kh < 0.72) {
        m.px = cx + (home - cx) * Math.cos(th);
        const side = Math.sin(th);
        m.py -= side * layout.ch * 0.025;
        m.sortY = m.y + (side > 0 ? -0.03 : 0.03); // passa por trás e pela frente
        const vx = -(home - cx) * Math.sin(th);
        m.flip = vx < 0;
        const ph = t * 10;
        P.pata1.rot = P.pata4.rot = 0.5 * Math.sin(ph);
        P.pata2.rot = P.pata3.rot = -0.5 * Math.sin(ph);
        body.sy = 1;
        P.cabeca.rot = -0.08;
      } else {
        // Deita-se.
        const lie = ease((kh - 0.72) / 0.12);
        body.sy = lerp(1, 0.64, lie);
      }
    }
  }

  // ---------- desenho ----------

  // Com o fogo aceso, os pastores são desenhados num canvas à parte para a
  // luz da fogueira só pintar as figuras (como a luz da manjedoura).
  target(ctx, t, layout) {
    this._fireLevels(t);
    this.fireCfgSize = layout.ch * Number(this.fireCfg.tamanho ?? 0.16);
    this.fireX = layout.px(Number(this.fireCfg.x ?? -0.52));
    this.fireY = layout.py(Number(this.fireCfg.y ?? 1.0));
    this._fl = 1 + Number(this.fx.tremeluzir ?? 0.14) * this.flicker.at(t);
    this.light = this.level * this._fl;
    // Só vale a pena desenhar à parte com fogo a sério (as brasas não iluminam).
    if (this.fx.luzNasFiguras === false || this.level < Number(this.fx.limiarLuz ?? 0.3)) return ctx;
    if (this._offFor !== layout.version || !this.off) {
      const b = this.box;
      b.x = 0;
      b.y = Math.max(0, Math.floor(layout.cy - layout.ch * 0.6));
      b.w = Math.max(1, Math.ceil(layout.cx + layout.cw * 0.08));
      b.h = Math.max(1, layout.H - b.y);
      this.off = makeCanvas(b.w, b.h);
      this.offCtx = this.off.getContext('2d');
      this._offFor = layout.version;
    }
    const g = this.offCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, this.box.w, this.box.h);
    g.setTransform(1, 0, 0, 1, -this.box.x, -this.box.y);
    return g;
  }

  after(ctx, t, layout, target) {
    if (target !== ctx) {
      const g = target;
      const R = layout.ch * Number(this.fx.alcanceLuz ?? 0.75);
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = clamp(this.light * Number(this.fx.luzFiguras ?? 0.65), 0, 1);
      g.drawImage(this.lightSprite, this.fireX - R, this.fireY - R * 0.85 - R, R * 2, R * 2);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.off, this.box.x, this.box.y);
    }
    this._drawFire(ctx, t, layout);
    this._drawNotes(ctx, t, layout);
  }

  _drawFire(ctx, t, layout) {
    const L = this.level, S = this.smokeLevel;
    if (L <= 0 && S <= 0.01) return;
    const x = this.fireX, y = this.fireY;
    const size = layout.ch * Number(this.fireCfg.tamanho ?? 0.16);
    const fl = this._fl;

    // Lenha.
    ctx.fillStyle = this.logColor;
    ctx.setTransform(size * 0.55, 0, 0, size * 0.55, x, y - size * 0.1);
    ctx.fill(this.logs);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    ctx.globalCompositeOperation = 'lighter';
    if (L > 0) {
      // Brilho no chão e à volta (largo e suave).
      const RG = size * 3.2;
      ctx.globalAlpha = clamp(L * fl * 0.55, 0, 1);
      ctx.drawImage(this.glow, x - RG, y - RG * 0.75, RG * 2, RG * 1.5);
      // Línguas de fogo.
      for (let i = 0; i < this.tongues.length; i++) {
        const tg = this.tongues[i];
        const h = size * tg.hh * (0.75 + 0.35 * tg.h.at(t)) * (0.25 + 0.75 * L);
        const w = size * tg.w * (0.6 + 0.4 * L);
        const sway = 0.18 * tg.sway.at(t);
        ctx.globalAlpha = clamp(0.55 + 0.45 * L, 0, 1) * (i === 2 ? 1 : 0.8);
        const c = Math.cos(sway), sn = Math.sin(sway);
        // Base da chama na lenha; roda à volta da base.
        ctx.setTransform((c * w) / 64, (sn * w) / 64, (-sn * h) / 128, (c * h) / 128, x + tg.dx * size, y - size * 0.12);
        ctx.drawImage(this.flame, -32, -128);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // Faúlhas.
      const nS = Math.round(this.sparks.length * L);
      const dot = (layout.H / 720) * 4;
      for (let i = 0; i < nS; i++) {
        const p = this.sparks[i];
        const tt = t + p.off;
        const age = (tt % p.L) / p.L;
        const j = Math.floor(tt / p.L) % p.count;
        const rise = size * (0.6 + 2.6 * age) * (0.7 + 0.5 * hash01(p.salt, j));
        const sx = x + (hash01(p.salt + 1, j) - 0.5) * size * 0.5 + Math.sin(age * 5 + j) * size * 0.25 * age;
        const a = (1 - age) ** 1.5 * L * (0.5 + 0.5 * hash01(p.salt + 2, j));
        if (a < 0.02) continue;
        const d = dot * (0.6 + 0.6 * hash01(p.salt + 3, j));
        ctx.globalAlpha = a;
        ctx.drawImage(this.spark, sx - d / 2, y - size * 0.3 - rise - d / 2, d, d);
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    // Fumo lento e translúcido.
    if (S > 0.01) {
      for (let i = 0; i < this.smoke.length; i++) {
        const p = this.smoke[i];
        const tt = t + p.off;
        const age = (tt % p.L) / p.L;
        const j = Math.floor(tt / p.L) % p.count;
        const r = size * (0.35 + 1.4 * age);
        const sx = x + (hash01(p.salt, j) - 0.5) * size * 0.3 + age * size * (0.6 + 0.6 * hash01(p.salt + 1, j));
        const sy = y - size * (0.6 + 3.2 * age);
        const a = Number(this.fx.fumo ?? 0.16) * S * Math.sin(Math.PI * age);
        if (a < 0.005) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(this.smokeSprite, sx - r, sy - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  _drawNotes(ctx, t, layout) {
    const play = this.flutePlaying;
    if (play <= 0.05) return;
    const size = layout.ch * Number(this.fx.tamanhoNotas ?? 0.05);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = this.noteColor;
    for (let i = 0; i < this.notes.length; i++) {
      const p = this.notes[i];
      const tt = t + p.off;
      const age = (tt % p.L) / p.L;
      const j = Math.floor(tt / p.L) % p.count;
      const nx = this._tipX + age * size * (2 + 2 * hash01(p.salt, j)) + Math.sin(age * 6 + j) * size * 0.4;
      const ny = this._tipY - age * size * (3 + 2 * hash01(p.salt + 1, j));
      const a = Math.sin(Math.PI * age) * play * 0.85;
      if (a < 0.02) continue;
      const sc = size * (0.6 + 0.4 * hash01(p.salt + 2, j));
      ctx.globalAlpha = a;
      ctx.setTransform(sc, 0, 0, sc, nx, ny);
      ctx.fill(this.note);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

// Chama: lágrima alongada, núcleo claro e bordo laranja que se apaga.
function flameSprite(hexOut, hexCore) {
  const w = 64, h = 128;
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  g.filter = 'blur(3px)';
  const grad = g.createRadialGradient(w / 2, h * 0.8, 2, w / 2, h * 0.7, h * 0.6);
  grad.addColorStop(0, rgba(hexCore, 1));
  grad.addColorStop(0.35, rgba(hexOut, 0.85));
  grad.addColorStop(1, rgba(hexOut, 0));
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(w / 2, 4);
  g.bezierCurveTo(w * 0.62, h * 0.35, w * 0.95, h * 0.6, w * 0.8, h * 0.88);
  g.bezierCurveTo(w * 0.7, h * 0.99, w * 0.3, h * 0.99, w * 0.2, h * 0.88);
  g.bezierCurveTo(w * 0.05, h * 0.6, w * 0.38, h * 0.35, w / 2, 4);
  g.fill();
  g.filter = 'none';
  return c;
}

