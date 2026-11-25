// Figuras da aldeia (Fase 4, entrega 2): eventos de ambiente da agenda
// (peso "pequeno", zona "aldeia" ou "longe") que seguem percursos com pontos
// de passagem definidos em config/aldeia.json.
//
//   padeira    junto ao forno: mete e tira o pão com a pá; a boca do forno
//              brilha mais quando abre;
//   lavadeira  vem do rio com a trouxa à cabeça e atravessa a ponte;
//   aguadeiro  vai à fonte com o cântaro e volta;
//   moleiro    da azenha para as casas com um saco de farinha às costas;
//   viajante   atravessa a paisagem ao longe com a lanterna a balançar, e
//              passa POR TRÁS da casota (fica escondido por ela);
//   galinhas   pormenor mínimo junto ao forno (sempre lá, a debicar).
//
// Profundidade: cada figura pertence a um plano (fundo/meio), com tamanho e
// cores da perspetiva atmosférica. Fade de entrada e saída; tudo é função do
// tempo (os eventos vêm da agenda pré-calculada).

import { clamp, glowSprite, scaleColor } from '../core/math.js';
import { Flicker, Noise } from '../core/noise.js';
import { buildFigure, drawFigure, figureStyle } from '../figures/figure.js';
import { ALDEOES, GALINHA } from '../figures/villagers.js';

const FOG = { fundo: [0.5, 0.55], meio: [0.3, 0.75] };
const HIDE = -1e5;
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

export class VillageFigures {
  constructor(cfg, events, vida, seed, cycleSeconds, village, narrative) {
    this.nar = narrative;
    this.cfg = cfg || {};
    this.vida = vida;
    this.village = village;
    this.cycle = cycleSeconds;
    const F = this.cfg.figuras || {};
    const paths = this.cfg.percursos || {};
    const r = () => ({ rot: 0, dx: 0, dy: 0, sy: 1 });
    this.people = Object.keys(ALDEOES)
      .filter((id) => (F[id]?.ativo ?? true) !== false)
      .map((id, i) => {
        const fc = F[id] || {};
        return {
          id,
          fig: buildFigure(ALDEOES[id]),
          ev: events.get(id),
          pts: (paths[fc.percurso || id]?.pontos || []).map((p) => [Number(p[0]), Number(p[1])]),
          mode: fc.modo || (id === 'padeira' ? 'fixo' : id === 'aguadeiro' ? 'idaVolta' : 'ida'),
          plane: fc.plano || (id === 'viajante' ? 'fundo' : 'meio'),
          h: Number(fc.altura ?? (id === 'viajante' ? 0.12 : 0.16)),
          pause: Number(fc.pausaSeg ?? 4),
          behind: id === 'viajante', // passa por trás da casota
          pose: {
            _corpo: r(), cabeca: r(), braco: r(), pe_tras: r(), pe_frente: r(), perna_tras: r(),
            perna_frente: r(), saco: r(), capa: r(), pao: r(), cantaro: r(),
          },
          flicker: new Flicker(seed + 5000 + i * 11, cycleSeconds),
          phase: i * 1.3,
          // calculado por frame
          x: 0, y: 0, hp: 0, flip: false, alpha: 0, walking: 0,
        };
      });
    this.hens = (F.galinhas?.ativo ?? true) !== false ? [0, 1] : [];
    this.henNoise = [new Noise(seed + 5100, 2.2, cycleSeconds, 2), new Noise(seed + 5101, 2.7, cycleSeconds, 2)];
    this.henFig = buildFigure(GALINHA);
    this.henPose = [{ cabeca: r() }, { cabeca: r() }];
    this.styles = {};
    // Aldeões à porta (reagem à narrativa): olham para o céu na anunciação e
    // seguem a caravana dos Reis com o olhar.
    this.watchers = (F.portas?.ativo ?? true) === false ? [] : (F.portas?.quem || [{ casa: 1, figura: 'aguadeiro' }, { casa: 3, figura: 'moleiro' }]).map((w) => ({
      casa: Number(w.casa ?? 0),
      fig: buildFigure(ALDEOES[w.figura] || ALDEOES.aguadeiro),
      kind: w.figura,
      pose: { _corpo: r(), cabeca: r(), braco: r(), saco: r(), cantaro: r(), pe_tras: r(), pe_frente: r(), perna_tras: r(), perna_frente: r() },
    }));
    this.magiGroup = null;
  }

  // Presença dos aldeões à porta (0..1) e o que estão a ver.
  _watch(t) {
    const nar = this.nar;
    if (!nar) return null;
    const an = nar.get('anunciacao'), rs = nar.get('reis');
    const w = this._w || (this._w = { k: 0, what: 0 });
    w.k = 0;
    w.what = 0;
    const span = (a, b) => (t <= a || t >= b ? 0 : Math.min(1, (t - a) / 3, (b - t) / 3));
    if (an) {
      const k = span(an.start + 4, an.end + 10);
      if (k > w.k) { w.k = k; w.what = 1; }
    }
    if (rs) {
      const k = span(rs.start, rs.actStart + 25);
      if (k > w.k) { w.k = k; w.what = 2; }
    }
    return w;
  }

  setTheme(theme) {
    const fig = theme.figuras || {};
    const fog = this.vida.p('profundidade').corNevoa || '#1b2b58';
    for (const [plane, [k, b]] of Object.entries(FOG)) this.styles[plane] = figureStyle(fig, scaleColor, { cor: fog, k, brilho: b });
    const L = theme.lanterna || {};
    this.light = glowSprite(64, L.cor || '#ffb347', [
      [0, 0.9],
      [0.2, 0.5],
      [0.6, 0.1],
      [1, 0],
    ]);
  }

  // Posição ao longo do percurso (u de 0 a 1 por comprimento), em px.
  _along(pts, u, layout, out) {
    const n = pts.length;
    if (n === 1) {
      out.x = layout.px(pts[0][0]);
      out.y = layout.py(pts[0][1]);
      out.dx = 0;
      return out;
    }
    let total = 0;
    for (let i = 1; i < n; i++) total += Math.hypot((pts[i][0] - pts[i - 1][0]) * layout.cw, (pts[i][1] - pts[i - 1][1]) * layout.ch);
    let d = clamp(u, 0, 1) * total;
    for (let i = 1; i < n; i++) {
      const sx = (pts[i][0] - pts[i - 1][0]) * layout.cw, sy = (pts[i][1] - pts[i - 1][1]) * layout.ch;
      const seg = Math.hypot(sx, sy);
      if (d <= seg || i === n - 1) {
        const k = seg > 0 ? Math.min(1, d / seg) : 0;
        out.x = layout.px(pts[i - 1][0]) + sx * k;
        out.y = layout.py(pts[i - 1][1]) + sy * k;
        out.dx = sx;
        return out;
      }
      d -= seg;
    }
    return out;
  }

  _update(p, t, layout) {
    const k = p.ev.at(t);
    p.alpha = 0;
    if (k < 0 || !p.pts.length) return;
    const ev = p.ev;
    const dur = Math.max(1, ev.durA ? (ev.durA + ev.durB) / 2 : 20);
    const fade = clamp(Math.min(k, 1 - k) / 0.08, 0, 1);
    const P = p.pose;
    P.pao.dx = HIDE;
    P.braco.rot = 0;
    P.saco.rot = 0;
    p.walking = 0;
    const o = (this._o = this._o || { x: 0, y: 0, dx: 0 });
    let u;
    if (p.mode === 'fixo') {
      u = 0;
    } else if (p.mode === 'idaVolta') {
      // vai (45 %), pausa, volta (45 %)
      const pk = clamp(p.pause / dur, 0, 0.3);
      const half = (1 - pk) / 2;
      if (k < half) u = ease(k / half);
      else if (k < half + pk) u = 1;
      else u = 1 - ease((k - half - pk) / half);
      p.walking = k < half || k > half + pk ? 1 : 0;
    } else {
      u = k;
      p.walking = 1;
    }
    this._along(p.pts, u, layout, o);
    // Ida e volta: na volta vira-se.
    const back = p.mode === 'idaVolta' && k > 0.5;
    p.flip = (o.dx < 0) !== back;
    p.x = o.x;
    p.y = o.y;
    p.hp = layout.size(p.h) * (p.plane === 'fundo' ? 0.85 : 1);
    p.alpha = fade;

    // Passo.
    const step = Math.sin(t * 6 + p.phase) * p.walking;
    P._corpo.dy = -Math.abs(step) * 2;
    P._corpo.rot = 0.02 * step;
    P.pe_tras.dx = 4 * step;
    P.pe_frente.dx = -4 * step;
    P.perna_tras.rot = 0.3 * step;
    P.perna_frente.rot = -0.3 * step;
    P.cabeca.rot = 0;

    if (p.id === 'padeira' && this.village) {
      // Ciclos de "meter e tirar": a pá entra no forno (forno abre) e sai com pão.
      const cyc = (k * 3) % 1;
      const inOut = Math.sin(Math.PI * cyc);
      P.braco.rot = 0.25 * inOut - 0.05;
      P.pao.dx = cyc > 0.5 ? 0 : HIDE;
      this.village.ovenBoost = Math.max(this.village.ovenBoost, inOut * fade);
      p.flip = false;
    }
    if (p.id === 'moleiro') {
      P._corpo.rot += 0.1; // curvado com o peso
      P.saco.rot = 0.06 * Math.sin(t * 6 + p.phase - 0.6);
    }
    if (p.id === 'viajante') P.braco.rot = 0.12 * Math.sin(t * 3 + p.phase - 0.5); // a lanterna balança
  }

  draw(ctx, t, layout, mask) {
    if (this.village) this.village.ovenBoost = 0;
    for (const p of this.people) this._update(p, t, layout);
    // Galinhas junto ao forno, a debicar.
    const ov = this.village && this.village.geo && this.village.geo.oven;
    if (ov && this.hens.length) {
      const st = this.styles.fundo;
      for (let i = 0; i < this.hens.length; i++) {
        const peck = clamp(this.henNoise[i].at(t) * 2, 0, 1);
        this.henPose[i].cabeca.rot = 0.9 * peck;
        const x = ov.x + (i ? 1 : -1) * ov.w * (1.6 + 0.6 * i) + this.village.ox;
        const y = ov.y + ov.h * 1.55 + this.village.oy;
        drawFigure(ctx, this.henFig, st, x, y, layout.ch * 0.035, i === 1, this.henPose[i]);
      }
    }
    // Aldeões à porta.
    const w = this._watch(t);
    if (w && w.k > 0.01 && this.village && this.village.doors) {
      const doors = this.village.doors;
      const st = this.styles.fundo;
      for (let i = 0; i < this.watchers.length; i++) {
        const a = this.watchers[i];
        const d = doors[a.casa % Math.max(1, doors.length)];
        if (!d) continue;
        const P = a.pose;
        P.saco.dx = HIDE;
        P.cantaro.dx = HIDE;
        let flip = i % 2 === 1;
        if (w.what === 1) {
          // Anunciação: olham para o céu (um aponta).
          P.cabeca.rot = -0.35 * w.k;
          P.braco.rot = a.kind === 'aguadeiro' ? -0.5 * w.k : 0;
          flip = true; // virados para o lado do anjo (esquerda)
        } else {
          // Reis: seguem a caravana com a cabeça.
          const cx = this.magiX ?? d.x;
          flip = cx < d.x;
          P.cabeca.rot = -0.08 + 0.05 * Math.sin(t * 0.7 + i);
          P.braco.rot = 0;
        }
        ctx.globalAlpha = w.k;
        drawFigure(ctx, a.fig, st, d.x + this.village.ox, d.y + this.village.oy, d.h * 0.95, flip, P);
        ctx.globalAlpha = 1;
      }
    }

    for (const p of this.people) {
      if (p.alpha <= 0.01) continue;
      const st = this.styles[p.plane] || this.styles.meio;
      const ox = this.village ? this.village.ox : 0, oy = this.village ? this.village.oy : 0;
      if (p.behind && mask) {
        ctx.save();
        mask.clipOutside(ctx, layout);
      }
      ctx.globalAlpha = p.alpha;
      if (p.fig.luz) this._light(ctx, t, p, ox, oy);
      ctx.globalAlpha = p.alpha;
      drawFigure(ctx, p.fig, st, p.x + ox, p.y + oy, p.hp, p.flip, p.pose);
      ctx.globalAlpha = 1;
      if (p.behind && mask) ctx.restore();
    }
  }

  _light(ctx, t, p, ox, oy) {
    const s = p.hp / p.fig.height;
    const [lx, ly] = p.fig.luz;
    const a = p.pose.braco.rot;
    const [px, py] = p.fig.luzPivo;
    const dx = lx - px, dy = ly - py;
    const x = px + dx * Math.cos(a) - dy * Math.sin(a);
    const y = py + dx * Math.sin(a) + dy * Math.cos(a) + (p.pose._corpo.dy || 0);
    const X = p.x + ox + x * s * (p.flip ? -1 : 1);
    const Y = p.y + oy + y * s;
    const R = p.hp * 0.5;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(p.alpha * 0.55 * (1 + 0.12 * p.flicker.at(t)), 0, 1);
    ctx.drawImage(this.light, X - R, Y - R, R * 2, R * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
}

// Máscara simples da casota (entrega 4 troca-a pelo polígono da calibração):
// recorta tudo EXCETO o retângulo da casota.
export const rectMask = {
  clipOutside(ctx, layout) {
    ctx.beginPath();
    ctx.rect(0, 0, layout.W, layout.H);
    ctx.rect(layout.cx, layout.cy, layout.cw, layout.ch);
    ctx.clip('evenodd');
  },
};
