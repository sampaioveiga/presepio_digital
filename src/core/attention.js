// Atenção: para onde cada personagem olha, a cada instante.
//
// Tudo é função pura do tempo do ciclo (sem estado entre frames):
//   - PONTOS DE INTERESSE (menino, estrela, anjo, coruja…): cada renderizador
//     escreve a posição (px) em `setPoint` uma vez por frame.
//   - AGENDA DE OLHARES por personagem, calculada uma vez por ciclo (semente
//     + número do ciclo): reações a eventos e a momentos da narrativa (com
//     atrasos diferentes por personagem) e olhares de repouso ocasionais. É uma
//     lista contínua de segmentos [início, alvo]; em cada instante o olhar passa
//     do alvo anterior ao atual durante `misturaSeg` (easing).
//   - AS MINI-CENAS podem mandar no olhar (cenas.json → 'olha'): o realizador
//     chama `setScene` em cada frame com o alvo de origem, o de destino e o
//     progresso; sem cena, vale a agenda.
// O ângulo da cabeça vem da geometria (cabeça → alvo), com limites; o alvo
// atrás da personagem espelha a cabeça (`sx` = -1); o tronco acompanha um pouco.

import { clamp, mulberry32 } from './math.js';

const DEG = Math.PI / 180;
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const lerp = (a, b, k) => a + (b - a) * k;
const NONE = -1; // sem alvo (repouso) ou, nas cenas, "voltar à agenda"

export class Attention {
  constructor(cfg, seed, cycleSeconds) {
    this.cfg = cfg || {};
    this.seed = seed | 0;
    this.cycle = cycleSeconds;
    this.enabled = this.cfg.ativo !== false;
    this.mix = Math.max(0.1, Number(this.cfg.misturaSeg ?? 0.7));
    this.trunk = Number(this.cfg.troncoSegue ?? 0.04);
    // Alvos (pontos de interesse): arrays paralelos.
    this.names = [];
    this._index = new Map();
    this.px = new Float32Array(32);
    this.py = new Float32Array(32);
    this.on = new Uint8Array(32);
    // Personagens que olham.
    this.lookers = [];
    this._lookerIndex = new Map();
    for (const name of Object.keys(this.cfg.personagens || {})) {
      if (name.startsWith('_')) continue;
      const c = this.cfg.personagens[name];
      this._lookerIndex.set(name, this.lookers.length);
      this.lookers.push({
        name,
        cfg: c,
        enabled: c.ativo !== false,
        art: Number(c.frente ?? 1) >= 0 ? 1 : -1,
        limFront: Number(c.limiteFrenteGraus ?? 35) * DEG,
        limBack: Number(c.limiteTrasGraus ?? 25) * DEG,
        canBack: c.podeOlharAtras !== false,
        ears: Number(c.orelhas ?? 0),
        starts: new Float64Array(0),
        targets: new Int16Array(0),
        // cena (por frame)
        sceneOn: false, sceneFrom: NONE, sceneTo: NONE, sceneK: 0,
        // para o debug
        hx: 0, hy: 0, dbg: NONE, flip: false,
      });
    }
    this.ver = -1;
    this._a = { rot: 0, sx: 1, lean: 0 };
    this._b = { rot: 0, sx: 1, lean: 0 };
    this._c = { rot: 0, sx: 1, lean: 0 };
    this.lastBuild = 0;
  }

  // Índice do alvo `name` (cria-o se não existir).
  id(name) {
    let i = this._index.get(name);
    if (i === undefined) {
      i = this.names.length;
      this.names.push(name);
      this._index.set(name, i);
      if (i >= this.px.length) {
        const grow = (A, T) => {
          const B = new T(A.length * 2);
          B.set(A);
          return B;
        };
        this.px = grow(this.px, Float32Array);
        this.py = grow(this.py, Float32Array);
        this.on = grow(this.on, Uint8Array);
      }
    }
    return i;
  }

  looker(name) {
    const i = this._lookerIndex.get(name);
    return i === undefined ? -1 : i;
  }

  setPoint(i, x, y, on) {
    this.px[i] = x;
    this.py[i] = y;
    this.on[i] = on ? 1 : 0;
  }

  // ---- agenda de olhares (uma vez por ciclo) ----
  ensure(events, narrative, loop) {
    if (this.ver === events.version) return;
    this.ver = events.version;
    this.build(events.list, narrative ? narrative.moments : [], loop);
  }

  build(eventList, moments, loop) {
    const C = this.cycle;
    const pick = (rnd, r) => lerp(r[0], r[1], rnd());
    for (let li = 0; li < this.lookers.length; li++) {
      const L = this.lookers[li];
      if (!L.enabled) {
        L.starts = new Float64Array(0);
        L.targets = new Int16Array(0);
        continue;
      }
      const rnd = mulberry32(this.seed * 7919 + loop * 104729 + li * 31 + 5);
      const segs = []; // { s, e, target, prio }
      // Reações a eventos da agenda.
      for (const rule of this.cfg.reacoes || []) {
        if (!rule.quem || !rule.quem.includes(L.name)) continue;
        const target = this.id(rule.alvo);
        for (const e of eventList) {
          if (e.name !== rule.evento) continue;
          if (rnd() > Number(rule.probabilidade ?? 1)) continue;
          const s = e.start + pick(rnd, rule.atrasoSeg || [0, 1]);
          segs.push({ s, e: Math.max(s + 1, e.end + Number(rule.extraSeg ?? 0)), target, prio: 2 });
        }
      }
      // Reações a momentos da narrativa.
      for (const rule of this.cfg.momentos || []) {
        if (!rule.quem || !rule.quem.includes(L.name)) continue;
        const m = moments.find((q) => q.id === rule.momento);
        if (!m || rnd() > Number(rule.probabilidade ?? 1)) continue;
        const f = rule.fase || 'tudo';
        const a = f === 'acao' ? m.actStart : f === 'saida' ? m.actEnd : m.start;
        const b = f === 'entrada' ? m.actStart : f === 'acao' ? m.actEnd : m.end;
        const s = a + pick(rnd, rule.atrasoSeg || [0, 1]);
        const target = this.id(rule.alvo);
        if (b > s) segs.push({ s, e: b + Number(rule.extraSeg ?? 0), target, prio: 3 });
      }
      // Olhares de repouso.
      const R = L.cfg.repouso;
      if (R && Array.isArray(R.alvos) && R.alvos.length) {
        const total = R.alvos.reduce((q, a) => q + Number(a[1] ?? 1), 0);
        let t = rnd() * (R.cadaSeg ? R.cadaSeg[0] : 10);
        while (t < C) {
          let r = rnd() * total, pickName = R.alvos[0][0];
          for (const a of R.alvos) {
            r -= Number(a[1] ?? 1);
            if (r <= 0) {
              pickName = a[0];
              break;
            }
          }
          const dur = pick(rnd, R.duracaoSeg || [2, 5]);
          segs.push({ s: t, e: t + dur, target: this.id(pickName), prio: 1 });
          t += dur + pick(rnd, R.cadaSeg || [8, 20]);
        }
      }
      this._flatten(L, segs);
    }
    this.lastBuild++;
  }

  // Segmentos sobrepostos → lista contínua [início → alvo] (maior prioridade
  // ganha; em empate, o que começou mais tarde).
  _flatten(L, segs) {
    const C = this.cycle;
    const cuts = new Set([0, C]);
    for (const g of segs) {
      cuts.add(clamp(g.s, 0, C));
      cuts.add(clamp(g.e, 0, C));
    }
    const pts = [...cuts].sort((a, b) => a - b);
    const starts = [], targets = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const mid = (pts[i] + pts[i + 1]) / 2;
      let best = null;
      for (const g of segs) {
        if (g.s <= mid && mid < g.e && (!best || g.prio > best.prio || (g.prio === best.prio && g.s > best.s))) best = g;
      }
      const tg = best ? best.target : NONE;
      if (!targets.length || targets[targets.length - 1] !== tg) {
        starts.push(pts[i]);
        targets.push(tg);
      }
    }
    if (!starts.length) {
      starts.push(0);
      targets.push(NONE);
    }
    L.starts = Float64Array.from(starts);
    L.targets = Int16Array.from(targets);
  }

  // ---- por frame ----
  beginFrame() {
    for (let i = 0; i < this.lookers.length; i++) this.lookers[i].sceneOn = false;
  }

  // Uma mini-cena manda no olhar de `li`: de `from` para `to` com progresso k
  // (alvo NONE = voltar à agenda).
  setScene(li, from, to, k) {
    const L = this.lookers[li];
    if (!L) return;
    L.sceneOn = true;
    L.sceneFrom = from;
    L.sceneTo = to;
    L.sceneK = k;
  }

  // Ângulo (rot, sx, lean) para olhar da cabeça (hx,hy) para o alvo `target`.
  _angle(L, target, hx, hy, flip, out) {
    out.rot = 0;
    out.sx = 1;
    out.lean = 0;
    if (target < 0 || !this.on[target]) return out;
    const dx = this.px[target] - hx, dy = this.py[target] - hy;
    const screenFacing = L.art * (flip ? -1 : 1);
    const fx = dx * screenFacing;
    const dist = Math.hypot(dx, dy) || 1;
    const front = fx >= 0;
    if (!front && !L.canBack) return out;
    const lim = front ? L.limFront : L.limBack;
    const pitch = clamp(Math.atan2(dy, Math.abs(fx)), -lim, lim);
    // A pose vive no espaço da figura (antes de espelhar): o sentido do nariz
    // é `art`; para trás a cabeça espelha-se e o sentido inverte-se.
    out.rot = (front ? L.art : -L.art) * pitch;
    out.sx = front ? 1 : -1;
    // Tronco: inclina-se para o lado do alvo (no espaço da figura).
    out.lean = -(front ? L.art : -L.art) * this.trunk * clamp(Math.abs(fx) / dist, 0, 1);
    return out;
  }

  // Calcula o olhar de `li` no instante t, com a cabeça em (hx,hy) no ecrã.
  // Escreve em `out`: rot (cabeça), sx (espelhar), lean (tronco), e `ears`.
  solve(li, t, hx, hy, flip, out) {
    out.rot = 0;
    out.sx = 1;
    out.lean = 0;
    out.ears = 0;
    const L = this.lookers[li];
    if (!this.enabled || !L || !L.enabled) {
      if (L) L.dbg = NONE;
      return out;
    }
    L.hx = hx;
    L.hy = hy;
    L.flip = flip;
    // Agenda: alvo anterior → atual.
    const st = L.starts;
    let dbg = NONE;
    const A = this._a;
    A.rot = 0; A.sx = 1; A.lean = 0;
    if (st.length) {
      let lo = 0, hi = st.length - 1, idx = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (st[mid] <= t) {
          idx = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      const cur = L.targets[idx];
      const prev = L.targets[idx === 0 ? st.length - 1 : idx - 1];
      const k = ease((t - st[idx]) / this.mix);
      const a = this._angle(L, prev, hx, hy, flip, this._b);
      const b = this._angle(L, cur, hx, hy, flip, this._c);
      A.rot = lerp(a.rot, b.rot, k);
      A.sx = lerp(a.sx, b.sx, k);
      A.lean = lerp(a.lean, b.lean, k);
      dbg = k > 0.5 ? cur : prev;
    }
    let rot = A.rot, sx = A.sx, lean = A.lean;
    // Cena: de `from` para `to` (NONE = a agenda acabada de calcular).
    if (L.sceneOn) {
      const a = L.sceneFrom < 0 ? A : this._angle(L, L.sceneFrom, hx, hy, flip, this._b);
      const aRot = a.rot, aSx = a.sx, aLean = a.lean;
      const b = L.sceneTo < 0 ? A : this._angle(L, L.sceneTo, hx, hy, flip, this._c);
      rot = lerp(aRot, b.rot, L.sceneK);
      sx = lerp(aSx, b.sx, L.sceneK);
      lean = lerp(aLean, b.lean, L.sceneK);
      dbg = L.sceneK > 0.5 ? (L.sceneTo < 0 ? dbg : L.sceneTo) : L.sceneFrom < 0 ? dbg : L.sceneFrom;
    }
    L.dbg = dbg;
    out.rot = rot;
    out.sx = sx;
    out.lean = lean;
    out.ears = rot * L.ears;
    return out;
  }

  // ---- debug ----
  describe() {
    const out = [];
    for (const L of this.lookers) {
      if (L.enabled && L.dbg >= 0) out.push(`${L.name}→${this.names[L.dbg]}`);
    }
    return out.length ? out.join(' · ') : 'ninguém a olhar para nada';
  }

  // Linhas da cabeça de cada personagem ao alvo atual (tecla A).
  drawDebug(ctx) {
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.font = '11px monospace';
    for (const L of this.lookers) {
      if (!L.enabled || L.dbg < 0 || !this.on[L.dbg]) continue;
      ctx.strokeStyle = '#38e8ff';
      ctx.fillStyle = '#38e8ff';
      ctx.beginPath();
      ctx.moveTo(L.hx, L.hy);
      ctx.lineTo(this.px[L.dbg], this.py[L.dbg]);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(this.px[L.dbg], this.py[L.dbg], 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText(`${L.name}→${this.names[L.dbg]}`, L.hx + 6, L.hy - 6);
    }
    ctx.restore();
  }
}

export { NONE as NO_TARGET };
