// Agenda de eventos aleatórios (ambiente), pré-calculada por ciclo.
//
// No início de cada ciclo (e ao arrancar) simula-se o ciclo inteiro com a
// semente (+ número do ciclo) e gera-se a lista de ocorrências, já com todas
// as regras aplicadas:
//   - frequência média (mediaSeg) e intervalo mínimo (intervaloMinSeg);
//   - janelas do ciclo em que pode acontecer (janelas) e condições (requer);
//   - zona do ecrã: dois eventos não-micro nunca ocupam a mesma zona;
//   - peso: 'micro' (piscar, orelhas: não conta nem bloqueia), 'pequeno',
//     'medio' (no máximo um médio de cada vez);
//   - suspensos durante os momentos guiados com pausaAmbiente (exceto micro);
//   - nada é lançado nos últimos minutos (emenda limpa);
//   - regra dos 30-60 s: se houver um silêncio maior do que silencioMaxSeg,
//     força-se um evento pequeno.
// Em execução, cada tipo só consulta a sua lista (procura binária): é uma
// função pura do tempo, sem estado — saltos e modo rápido funcionam.
//
// Interface usada pelos renderizadores (igual à anterior):
//   events.get('nome').at(t) → progresso 0..1 ou -1; .r1 .r2 .r3 = parâmetros.

import { clamp, mulberry32 } from './math.js';

export const PESOS = { micro: 0, pequeno: 1, medio: 2 };

class EventTrack {
  constructor(name, cfg, cycle) {
    this.name = name;
    this.cfg = cfg;
    this.enabled = cfg.ativo !== false;
    this.weight = PESOS[cfg.peso] ?? 1;
    this.zone = cfg.zona || 'geral';
    this.mean = Math.max(1, Number(cfg.mediaSeg ?? 60));
    this.minGap = Math.max(0, Number(cfg.intervaloMinSeg ?? 0));
    const d = cfg.duracaoSeg ?? 2;
    this.durA = Array.isArray(d) ? Number(d[0]) : Number(d);
    this.durB = Array.isArray(d) ? Number(d[1]) : Number(d);
    this.windows = (Array.isArray(cfg.janelas) ? cfg.janelas : [[0, cycle / 60]]).map(([a, b]) => [a * 60, b * 60]);
    this.requires = cfg.requer || null;
    this.forcible = cfg.forcavel !== undefined ? !!cfg.forcavel : this.weight === 1;
    // Mini-cenas: `atores` (duas ocorrências não partilham atores ao mesmo
    // tempo) e `maxPorCiclo` (0 = sem limite; para os momentos de humor).
    this.actors = Array.isArray(cfg.atores) ? cfg.atores : [];
    this.maxPerCycle = Math.max(0, Math.floor(Number(cfg.maxPorCiclo ?? 0)));
    // `ignoraPausa`: acontece mesmo durante um momento guiado com pausaAmbiente
    // (as cenas dos Reis acompanham a própria adoração).
    this.ignorePause = !!cfg.ignoraPausa;
    this.cycle = cycle;
    // Ocorrências deste ciclo (arrays paralelos, sem objetos por ocorrência).
    this.starts = new Float64Array(0);
    this.ends = new Float64Array(0);
    this.p1 = new Float32Array(0);
    this.p2 = new Float32Array(0);
    this.p3 = new Float32Array(0);
    this.manualStart = -1;
    this.manualDur = 0;
    this.r1 = 0;
    this.r2 = 0;
    this.r3 = 0;
  }

  inWindow(a, b) {
    for (const [wa, wb] of this.windows) {
      if (wa <= wb) {
        if (a >= wa && b <= wb) return true;
      } else if (a >= wa || b <= wb) return true; // janela que dá a volta
    }
    return false;
  }

  setList(list) {
    const n = list.length;
    this.starts = new Float64Array(n);
    this.ends = new Float64Array(n);
    this.p1 = new Float32Array(n);
    this.p2 = new Float32Array(n);
    this.p3 = new Float32Array(n);
    list.forEach((o, i) => {
      this.starts[i] = o.start;
      this.ends[i] = o.end;
      this.p1[i] = o.r1;
      this.p2[i] = o.r2;
      this.p3[i] = o.r3;
    });
  }

  // Progresso 0..1 da ocorrência ativa no instante t, ou -1.
  at(t) {
    if (this.manualStart >= 0) {
      const e = (t - this.manualStart + this.cycle) % this.cycle;
      if (e < this.manualDur) {
        this.r1 = (this.manualStart * 0.6180339) % 1;
        this.r2 = (this.manualStart * 0.4142135) % 1;
        this.r3 = (this.manualStart * 0.7320508) % 1;
        return e / this.manualDur;
      }
      this.manualStart = -1;
    }
    const s = this.starts;
    let lo = 0, hi = s.length - 1, idx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (s[mid] <= t) {
        idx = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    if (idx < 0 || t >= this.ends[idx]) return -1;
    this.r1 = this.p1[idx];
    this.r2 = this.p2[idx];
    this.r3 = this.p3[idx];
    return (t - s[idx]) / (this.ends[idx] - s[idx]);
  }

  trigger(t) {
    this.manualStart = t;
    this.manualDur = (this.durA + this.durB) / 2;
  }
}

export class Events {
  constructor(cfg, seed, cycle) {
    this.seed = seed | 0;
    this.cycle = cycle;
    this.tracks = new Map();
    for (const name of Object.keys(cfg || {})) {
      if (name.startsWith('_') || typeof cfg[name] !== 'object') continue;
      this.tracks.set(name, new EventTrack(name, cfg[name], cycle));
    }
    this.names = [...this.tracks.keys()];
    this._next = 0;
    this._dummy = { at: () => -1, r1: 0, r2: 0, r3: 0, enabled: false };
    this.narrative = null;
    this.cond = () => true;
    this.loop = -1;
    this.list = []; // ocorrências do ciclo (para o debug e a vista do ciclo)
    this.forced = 0;
    this.version = 0;
  }

  // Liga a agenda à narrativa e às condições (ex.: céu visível).
  setContext(narrative, cond) {
    this.narrative = narrative;
    this.cond = cond;
    this.loop = -1;
  }

  get(name) {
    return this.tracks.get(name) || this._dummy;
  }

  // Refaz a agenda quando muda o ciclo (barato; uma vez por ciclo).
  ensure(loop) {
    const ag = (this.narrative && this.narrative.agenda) || {};
    const key = ag.novaAgendaPorCiclo === false ? 0 : loop;
    if (key === this.loop) return;
    this.loop = key;
    this.build(key);
  }

  build(loop) {
    const C = this.cycle;
    const ag = (this.narrative && this.narrative.agenda) || {};
    const tail = C - Number(ag.fimSemEventosMin ?? 0.6) * 60;
    const silence = Math.max(10, Number(ag.silencioMaxSeg ?? 45));
    const maxSim = Math.max(1, Math.floor(ag.maxSimultaneos ?? 1));
    const rnd = mulberry32(this.seed * 1009 + loop * 7919 + 17);
    const nar = this.narrative;
    const paused = (a, b) => (nar ? nar.pausedBetween(a, b) : false);

    // 1) Candidatos de cada tipo (processo com intervalo mínimo + exponencial).
    const cand = [];
    for (const tr of this.tracks.values()) {
      if (!tr.enabled) continue;
      let t = rnd() * tr.mean * 0.6;
      while (t < tail) {
        const dur = tr.durA + (tr.durB - tr.durA) * rnd();
        cand.push({ tr, start: t, end: t + dur, r1: rnd(), r2: rnd(), r3: rnd(), forced: false });
        const extra = Math.max(0, tr.mean - tr.minGap - dur);
        t += dur + tr.minGap + -Math.log(1 - rnd() * 0.999) * extra;
      }
    }
    cand.sort((a, b) => a.start - b.start);

    // 2) Aceitação gulosa com todas as regras.
    const accepted = [];
    const lastEnd = new Map();
    const counts = new Map();
    const can = (c, relaxGap = 1) => {
      const tr = c.tr;
      if (c.end > tail) return false;
      if (tr.maxPerCycle > 0 && (counts.get(tr) || 0) >= tr.maxPerCycle) return false;
      if (!tr.inWindow(c.start, c.end)) return false;
      if (tr.requires && !(this.cond(tr.requires, c.start) && this.cond(tr.requires, c.end))) return false;
      const le = lastEnd.get(tr);
      if (le !== undefined && c.start - le < tr.minGap * relaxGap) return false;
      if (tr.weight > 0) {
        if (!tr.ignorePause && paused(c.start, c.end)) return false;
        let sim = 0;
        for (const o of accepted) {
          if (o.ghost || o.tr.weight === 0 || o.end <= c.start || o.start >= c.end) continue;
          if (o.tr.zone === tr.zone) return false;
          if (tr.weight === 2 && o.tr.weight === 2) return false;
          if (tr.actors.length && o.tr.actors && o.tr.actors.some((a) => tr.actors.includes(a))) return false;
          if (++sim >= maxSim) return false;
        }
      } else {
        // micro: só não se sobrepõe a si próprio
        for (const o of accepted) if (o.tr === tr && !(o.end <= c.start || o.start >= c.end)) return false;
      }
      return true;
    };
    for (const c of cand) {
      if (can(c)) {
        accepted.push(c);
        lastEnd.set(c.tr, c.end);
        counts.set(c.tr, (counts.get(c.tr) || 0) + 1);
      }
    }

    // 3) Regra dos 30-60 s: preencher silêncios com eventos pequenos.
    const forcibles = [...this.tracks.values()].filter((tr) => tr.enabled && tr.forcible && tr.weight === 1);
    let forced = 0;
    for (let guard = 0; guard < 200; guard++) {
      const spans = nar ? nar.activitySpans() : [];
      for (const o of accepted) if (o.tr.weight > 0 || o.ghost) spans.push([o.start, o.end]);
      spans.sort((a, b) => a[0] - b[0]);
      let cursor = 0, gapAt = -1, gapEnd = 0;
      for (const [a, b] of spans) {
        if (a - cursor > silence) {
          gapAt = cursor;
          gapEnd = a;
          break;
        }
        cursor = Math.max(cursor, b);
      }
      if (gapAt < 0 && tail - cursor > silence) {
        gapAt = cursor;
        gapEnd = tail;
      }
      if (gapAt < 0) break;
      // Tenta pôr um evento pequeno a meio do silêncio permitido.
      let placed = false;
      const order = forcibles.slice().sort(() => rnd() - 0.5);
      for (let s = gapAt + silence * 0.6; s < gapEnd && !placed; s += 4) {
        for (const tr of order) {
          const dur = tr.durA + (tr.durB - tr.durA) * rnd();
          const c = { tr, start: s, end: s + dur, r1: rnd(), r2: rnd(), r3: rnd(), forced: true };
          if (can(c, 0.4)) {
            accepted.push(c);
            lastEnd.set(tr, Math.max(lastEnd.get(tr) ?? 0, c.end));
            forced++;
            placed = true;
            break;
          }
        }
      }
      if (!placed) {
        // Não há nada que caiba: aceita o silêncio (fica a vermelho na vista).
        // Avança: marca este silêncio como "visto" (não entra na agenda).
        accepted.push({ tr: { weight: 0, zone: '', name: '' }, start: gapAt, end: gapEnd, ghost: true });
      }
    }

    const real = accepted.filter((c) => !c.ghost).sort((a, b) => a.start - b.start);
    for (const tr of this.tracks.values()) tr.setList(real.filter((c) => c.tr === tr));
    this.list = real.map((c) => ({
      name: c.tr.name,
      start: c.start,
      end: c.end,
      weight: c.tr.weight,
      zone: c.tr.zone,
      forced: c.forced,
    }));
    this.forced = forced;
    this.version++;
  }

  // Força o próximo tipo de evento (rotativo). Devolve o nome.
  triggerNext(t) {
    if (!this.names.length) return null;
    const name = this.names[this._next++ % this.names.length];
    this.tracks.get(name).trigger(t);
    return name;
  }

  // Para o debug (4× por segundo).
  activeList(t) {
    const out = [];
    for (const [name, tr] of this.tracks) if (tr.at(t) >= 0) out.push(name);
    return out;
  }

  upcoming(t, n = 3) {
    const out = [];
    for (const e of this.list) {
      if (e.start > t && e.weight > 0) out.push(e);
      if (out.length >= n) break;
    }
    return out;
  }

  // Segundos desde que terminou o último acontecimento visível (evento não-
  // micro ou momento guiado); 0 se algo está a acontecer agora.
  sinceLast(t) {
    let last = -Infinity;
    for (const e of this.list) {
      if (e.weight === 0 || e.start > t) continue;
      if (t < e.end) return 0;
      last = Math.max(last, e.end);
    }
    if (this.narrative) {
      for (const [a, b] of this.narrative.activitySpans()) {
        if (a > t) continue;
        if (t < b) return 0;
        last = Math.max(last, b);
      }
    }
    return last === -Infinity ? t : clamp(t - last, 0, this.cycle);
  }
}
