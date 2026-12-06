// Mini-cenas: sequências curtas de poses, objetos e olhares entre personagens
// (config/cenas.json + config/poses.json).
//
// Tudo é função pura do tempo: a agenda de eventos (core/events.js) decide
// QUANDO cada cena acontece (cada cena é um evento 'cena_<id>' com zona, peso,
// janelas e atores) e aqui só se converte o progresso da cena em poses:
//
//   - cada PASSO tem uma duração e, por ator, a pose a que chega; a pose é
//     interpolada (easing) da pose do passo anterior até à deste, durante
//     `transSeg`, e depois mantém-se. Não há estado acumulado.
//   - as poses são DESVIOS em relação ao repouso (rot em radianos, dx/dy em
//     unidades da figura, sy/sx = escala, kx = inclinação lateral) e SOMAM-SE às micro-animações da
//     figura (respiração, oscilações), por isso a figura nunca "congela".
//   - os OBJETOS (o Menino…) têm um titular por passo (figura + âncora); na
//     mudança de titular a posição interpola entre as duas âncoras durante
//     `entregaSeg`, sem saltos.
//   - `osc` acrescenta uma oscilação (embalar) com entrada e saída suaves.
//   - `brilho` (0..1) realça o brilho da manjedoura durante o passo;
//     `vapor` (["boi","burro"]) faz esses animais deitar o bafo para o Menino;
//     os objetos podem ter `alfa` (aparecem/desaparecem sem saltos).
//   - `olha` ({ personagem: alvo }) manda no olhar da personagem durante o
//     passo (o alvo 'agenda' ou null devolve o olhar à agenda de atenção);
//     o olhar muda do alvo anterior para o novo em `misturaSeg`.
//
// A cena começa e acaba no repouso (a última pose de cada ator é 'repouso').

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const TAU = Math.PI * 2;
const FIELDS = ['rot', 'dx', 'dy', 'sy', 'sx', 'kx'];
const DEFAULT = { rot: 0, dx: 0, dy: 0, sy: 1, sx: 1, kx: 0 };

// Prefixo do nome do evento na agenda.
export const EVENT_PREFIX = 'cena_';

// Biblioteca de poses compilada: poses[ator][nome] = { chave: {rot,dx,dy,sy,sx} }
// com TODAS as chaves da figura (as que faltam ficam neutras), e keys[ator].
class PoseLibrary {
  constructor(cfg, warnings) {
    this.poses = {};
    this.keys = {};
    for (const actor of Object.keys(cfg || {})) {
      if (actor.startsWith('_')) continue;
      const defs = cfg[actor];
      const keys = new Set();
      for (const name of Object.keys(defs)) {
        if (name.startsWith('_')) continue;
        for (const k of Object.keys(defs[name] || {})) if (!k.startsWith('_') || k === '_corpo') keys.add(k);
      }
      this.keys[actor] = [...keys];
      this.poses[actor] = {};
      for (const name of Object.keys(defs)) {
        if (name.startsWith('_')) continue;
        const full = {};
        for (const k of this.keys[actor]) {
          const src = (defs[name] || {})[k] || {};
          full[k] = { ...DEFAULT };
          for (const f of FIELDS) if (src[f] !== undefined) full[k][f] = Number(src[f]);
        }
        this.poses[actor][name] = full;
      }
      if (!this.poses[actor].repouso) {
        const rest = {};
        for (const k of this.keys[actor]) rest[k] = { ...DEFAULT };
        this.poses[actor].repouso = rest;
      }
    }
    this.warnings = warnings;
  }

  get(actor, name) {
    const p = this.poses[actor] && this.poses[actor][name];
    if (!p) {
      this.warnings.push(`pose "${actor}.${name}" não existe em poses.json; a usar repouso`);
      return this.poses[actor] ? this.poses[actor].repouso : null;
    }
    return p;
  }
}

export class SceneBook {
  constructor(cfg, posesCfg) {
    this.warnings = [];
    this.lib = new PoseLibrary(posesCfg, this.warnings);
    this.props = {}; // objetos: id -> { titular, ancora, rot, alfa } em repouso
    this.propCfg = {};
    for (const [id, o] of Object.entries((cfg && cfg.objetos) || {})) {
      if (id.startsWith('_')) continue;
      this.props[id] = {
        holder: o.repouso?.titular || 'manjedoura',
        anchor: o.repouso?.ancora || '',
        rot: Number(o.repouso?.rot ?? 0),
        alpha: Number(o.repouso?.alfa ?? 1),
      };
      this.propCfg[id] = o;
    }
    this.vaporCfg = (cfg && cfg.vapor) || {};
    this.scenes = [];
    const raw = (cfg && cfg.cenas) || {};
    for (const id of Object.keys(raw)) {
      if (id.startsWith('_')) continue;
      const s = this._compile(id, raw[id]);
      if (s) this.scenes.push(s);
    }
    for (const w of this.warnings) console.warn('[cenas]', w);
  }

  _compile(id, c) {
    if (!c || c.ativo === false) return null;
    const steps = Array.isArray(c.passos) ? c.passos : [];
    if (!steps.length) {
      this.warnings.push(`cena "${id}" sem passos`);
      return null;
    }
    // Atores que têm pose (figuras) e objetos que a cena mexe.
    const actors = new Set(), propIds = new Set();
    for (const st of steps) {
      for (const a of Object.keys(st.poses || {})) actors.add(a);
      for (const o of Object.keys(st.objetos || {})) propIds.add(o);
    }
    const prevPose = {}, prevObj = {}, prevLook = {};
    let prevGlow = 0;
    const vaporOpen = {}; // ator -> { actor, a, b }
    const vapor = [];
    for (const a of actors) prevPose[a] = this.lib.get(a, 'repouso');
    for (const o of propIds) prevObj[o] = { ...(this.props[o] || { holder: 'manjedoura', anchor: '', rot: 0 }) };
    let t0 = 0;
    const out = [];
    for (const st of steps) {
      const dur = Math.max(0.1, Number(st.dur ?? 1));
      const trans = clamp(Number(st.transSeg ?? dur), 0.05, dur);
      const step = { start: t0, dur, trans, from: {}, to: {}, osc: [], objs: [], looks: [], glowFrom: prevGlow, glowTo: Number(st.brilho ?? 0) };
      prevGlow = step.glowTo;
      // Vapor: intervalos contínuos por animal.
      const emitting = new Set(st.vapor || []);
      for (const a of emitting) {
        if (vaporOpen[a]) vaporOpen[a].b = t0 + dur;
        else {
          vaporOpen[a] = { actor: a, a: t0, b: t0 + dur };
          vapor.push(vaporOpen[a]);
        }
      }
      for (const a of Object.keys(vaporOpen)) if (!emitting.has(a)) delete vaporOpen[a];
      // Olhares: { personagem: alvo|null }; o que não vem mantém o anterior.
      for (const a of Object.keys(st.olha || {})) {
        if (!(a in prevLook)) prevLook[a] = null;
      }
      const lookNow = {};
      for (const a of Object.keys(prevLook)) {
        const v = st.olha && a in st.olha ? st.olha[a] : prevLook[a];
        lookNow[a] = v === 'agenda' ? null : v;
      }
      for (const a of Object.keys(lookNow)) step.looks.push({ actor: a, from: prevLook[a], to: lookNow[a] });
      for (const a of Object.keys(lookNow)) prevLook[a] = lookNow[a];
      for (const a of actors) {
        step.from[a] = prevPose[a];
        const name = st.poses && st.poses[a];
        step.to[a] = name ? this.lib.get(a, name) : prevPose[a];
        prevPose[a] = step.to[a];
      }
      for (const o of propIds) {
        const given = st.objetos && st.objetos[o];
        const from = prevObj[o];
        const to = given
          ? {
              holder: given.titular ?? from.holder,
              anchor: given.ancora ?? from.anchor,
              rot: Number(given.rot ?? from.rot),
              alpha: Number(given.alfa ?? from.alpha),
            }
          : from;
        step.objs.push({ id: o, from, to, deliver: clamp(Number(st.entregaSeg ?? 0.9), 0.05, dur) });
        prevObj[o] = to;
      }
      for (const o of st.osc || []) {
        step.osc.push({
          actor: o.ator,
          part: o.parte,
          field: o.campo || 'rot',
          amp: Number(o.amp ?? 0.05),
          period: Math.max(0.2, Number(o.periodoSeg ?? 2)),
          phase: Number(o.fase ?? 0),
        });
      }
      out.push(step);
      t0 += dur;
    }
    // No fim, o olhar volta à agenda de atenção (sem salto: mistura).
    const lastLooks = out[out.length - 1].looks;
    for (const a of Object.keys(prevLook)) {
      if (prevLook[a] !== null && !lastLooks.some((q) => q.actor === a && q.to === null)) {
        out[out.length - 1].looks.push({ actor: a, from: prevLook[a], to: null, endOfScene: true });
      }
    }
    return {
      id,
      name: c.nome || id,
      total: t0,
      steps: out,
      actors: [...actors],
      propIds: [...propIds],
      group: c.grupo || 'casota',
      vapor,
      cfg: c,
      event: EVENT_PREFIX + id,
    };
  }

  // Configuração das cenas como eventos da agenda (eventos.json).
  eventConfig() {
    const cfg = {};
    for (const s of this.scenes) {
      const c = s.cfg;
      cfg[s.event] = {
        ativo: true,
        mediaSeg: Number(c.mediaSeg ?? 240),
        intervaloMinSeg: Number(c.intervaloMinSeg ?? 120),
        duracaoSeg: s.total,
        zona: c.zona || 'casota',
        peso: c.peso || 'medio',
        janelas: c.janelas,
        requer: c.requer,
        forcavel: false,
        atores: [...s.actors, ...s.propIds],
        maxPorCiclo: c.maxPorCiclo ?? 0,
        ignoraPausa: !!c.ignoraPausa,
        _nota: c.nome || s.id,
      };
      if (cfg[s.event].janelas === undefined) delete cfg[s.event].janelas;
      if (cfg[s.event].requer === undefined) delete cfg[s.event].requer;
    }
    return cfg;
  }
}

// Estado de um objeto (reutilizado): quem o segura agora e para onde vai.
function makePropState(rest) {
  return {
    active: false,
    fromHolder: rest.holder,
    fromAnchor: rest.anchor,
    toHolder: rest.holder,
    toAnchor: rest.anchor,
    k: 1,
    fromRot: rest.rot,
    toRot: rest.rot,
    fromAlpha: rest.alpha,
    toAlpha: rest.alpha,
    alpha: rest.alpha,
  };
}

export class SceneDirector {
  constructor(book, events, attention = null) {
    this.attention = attention;
    this.book = book;
    this.scenes = book.scenes;
    for (const s of this.scenes) s.track = events.get(s.event);
    this.props = {};
    for (const id of Object.keys(book.props)) this.props[id] = makePropState(book.props[id]);
    // Atores com cena ativa neste frame (convidados só se desenham então).
    this.active = {};
    for (const s of this.scenes) for (const a of s.actors) this.active[a] = false;
    this._actorKeys = Object.keys(this.active);
    // Brilho extra da manjedoura pedido pelas cenas (0..1).
    this.glow = 0;
    // Vapor: um registo por intervalo configurado (reutilizados).
    this.steam = [];
    for (const s of this.scenes) {
      for (const v of s.vapor) this.steam.push({ scene: s, actor: v.actor, a: v.a, b: v.b, on: false, tau: 0 });
    }
    this.vapor = book.vaporCfg;
    this._propList = Object.values(this.props); // para repor sem alocar
    this.list = this.scenes.map((s) => s.id);
    // Olhares: nomes → índices (alvo e personagem), uma vez.
    if (attention) {
      for (const s of this.scenes) {
        for (const st of s.steps) {
          for (const lk of st.looks) {
            lk.li = attention.looker(lk.actor);
            lk.fromId = lk.from === null ? -1 : attention.id(lk.from);
            lk.toId = lk.to === null ? -1 : attention.id(lk.to);
          }
        }
      }
    }
    this._next = 0;
  }

  prop(id) {
    return this.props[id] || null;
  }

  // Soma as poses das cenas ativas às poses das figuras (`poses[ator]`) e
  // atualiza os objetos. Chamar DEPOIS das micro-animações.
  // `group` = 'casota' (Sagrada Família e animais) ou 'pastores': cada grupo é
  // aplicado pelo seu renderizador (a ordem das camadas é diferente).
  apply(t, poses, group = 'casota') {
    if (group === 'casota') {
      for (let i = 0; i < this._propList.length; i++) this._propList[i].active = false;
      for (let i = 0; i < this._actorKeys.length; i++) this.active[this._actorKeys[i]] = false;
      for (let i = 0; i < this.steam.length; i++) this.steam[i].on = false;
      this.glow = 0;
    }
    for (let n = 0; n < this.scenes.length; n++) {
      const s = this.scenes[n];
      if (s.group !== group) continue;
      const p = s.track.at(t);
      if (p < 0) continue;
      const tau = p * s.total;
      const steps = s.steps;
      let i = 0;
      while (i + 1 < steps.length && tau >= steps[i + 1].start) i++;
      const st = steps[i];
      const local = tau - st.start;
      const k = ease(local / st.trans);
      for (let n3 = 0; n3 < s.actors.length; n3++) this.active[s.actors[n3]] = true;
      const gl = st.glowFrom + (st.glowTo - st.glowFrom) * k;
      if (gl > this.glow) this.glow = gl;
      for (let n3 = 0; n3 < this.steam.length; n3++) {
        const rec = this.steam[n3];
        if (rec.scene !== s) continue;
        rec.tau = tau;
        rec.on = tau >= rec.a && tau <= rec.b + 3; // +3 s: os últimos sopros acabam de subir
      }
      for (let n2 = 0; n2 < s.actors.length; n2++) {
        const actor = s.actors[n2];
        const target = poses[actor];
        if (!target) continue;
        const A = st.from[actor], B = st.to[actor];
        const keys = this.book.lib.keys[actor];
        for (let j = 0; j < keys.length; j++) {
          const key = keys[j];
          const a = A[key], b = B[key], o = target[key];
          if (!o) continue;
          o.rot += a.rot + (b.rot - a.rot) * k;
          o.dx += a.dx + (b.dx - a.dx) * k;
          o.dy += a.dy + (b.dy - a.dy) * k;
          o.sy += a.sy + (b.sy - a.sy) * k - 1;
          o.sx *= a.sx + (b.sx - a.sx) * k;
          o.kx += a.kx + (b.kx - a.kx) * k;
        }
      }
      // Olhares da cena sobre a agenda de atenção.
      if (this.attention) {
        for (let j = 0; j < st.looks.length; j++) {
          const lk = st.looks[j];
          if (lk.li < 0) continue;
          // O passo final manda a personagem de volta à agenda.
          this.attention.setScene(lk.li, lk.fromId, lk.toId, ease(local / this.attention.mix));
        }
      }
      // Oscilações (embalar…) com entrada e saída suaves.
      for (let j = 0; j < st.osc.length; j++) {
        const os = st.osc[j];
        const target = poses[os.actor];
        const o = target && target[os.part];
        if (!o) continue;
        const env = ease(local / 0.7) * ease((st.dur - local) / 0.7);
        o[os.field] += os.amp * env * Math.sin((TAU * local) / os.period + os.phase);
      }
      for (let j = 0; j < st.objs.length; j++) {
        const ob = st.objs[j];
        const ps = this.props[ob.id];
        if (!ps) continue;
        ps.active = true;
        // Em cada passo, o objeto passa do titular anterior ao novo durante
        // `deliver` segundos (a posição interpola entre as duas âncoras).
        ps.fromHolder = ob.from.holder;
        ps.fromAnchor = ob.from.anchor;
        ps.fromRot = ob.from.rot;
        ps.toHolder = ob.to.holder;
        ps.toAnchor = ob.to.anchor;
        ps.toRot = ob.to.rot;
        ps.fromAlpha = ob.from.alpha;
        ps.toAlpha = ob.to.alpha;
        ps.k = ease(local / ob.deliver);
        ps.alpha = ps.fromAlpha + (ps.toAlpha - ps.fromAlpha) * ps.k;
      }
    }
  }

  // Texto para o overlay de debug (só quando está visível).
  describe(t) {
    const out = [];
    for (const s of this.scenes) {
      const p = s.track.at(t);
      if (p < 0) continue;
      const tau = p * s.total;
      let i = 0;
      while (i + 1 < s.steps.length && tau >= s.steps[i + 1].start) i++;
      out.push(`${s.id} · passo ${i + 1}/${s.steps.length} · ${tau.toFixed(1)}/${s.total.toFixed(0)} s`);
    }
    return out;
  }

  // Força a cena seguinte da lista (tecla J). Devolve o nome.
  triggerNext(t, events) {
    if (!this.scenes.length) return null;
    const s = this.scenes[this._next++ % this.scenes.length];
    events.get(s.event).trigger(t);
    return s.name;
  }
}
