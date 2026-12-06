// Narrativa: momentos guiados (config/narrativa.json), cada um com três
// fases — entrada, ação e saída — e, opcionalmente, dependente de outro
// ("depoisDe"). As dependências resolvem-se ao carregar; tudo o resto é uma
// função pura do tempo do ciclo.
//
// Uso nos renderizadores:
//   const s = narrative.state('anunciacao', t);
//   s.active, s.phase (0 nada, 1 entrada, 2 ação, 3 saída), s.k (progresso
//   da fase, 0..1), s.u (progresso do momento todo), s.since (segundos
//   desde o início), s.after (já terminou), s.before (ainda não começou).

export const NADA = 0, ENTRADA = 1, ACAO = 2, SAIDA = 3;
const PHASE_NAMES = ['', 'entrada', 'ação', 'saída'];

export class Narrative {
  constructor(cfg, cycleSeconds) {
    this.cycle = cycleSeconds;
    this.agenda = (cfg && cfg.agenda) || {};
    this.warnings = [];
    const raw = ((cfg && cfg.momentos) || []).filter((m) => m && m.id && m.ativo !== false);
    const byId = new Map(raw.map((m) => [m.id, m]));
    const resolved = new Map();
    const resolve = (m, depth = 0) => {
      if (resolved.has(m.id)) return resolved.get(m.id);
      if (depth > 20) throw new Error(`narrativa: dependência circular em "${m.id}"`);
      let start;
      if (m.depoisDe) {
        const dep = byId.get(m.depoisDe);
        if (!dep) {
          this.warnings.push(`"${m.id}": depoisDe "${m.depoisDe}" não existe; a usar o minuto 0`);
          start = 0;
        } else start = resolve(dep, depth + 1).end + Number(m.atrasoSeg ?? 0);
      } else start = Number(m.inicio ?? 0) * 60;
      const ent = Math.max(0, Number(m.entradaSeg ?? 0));
      const act = Math.max(0, Number(m.acaoSeg ?? 0));
      const sai = Math.max(0, Number(m.saidaSeg ?? 0));
      const r = {
        id: m.id,
        name: m.nome || m.id,
        start,
        ent,
        act,
        sai,
        actStart: start + ent,
        actEnd: start + ent + act,
        end: start + ent + act + sai,
        pause: !!m.pausaAmbiente,
        params: m,
      };
      resolved.set(m.id, r);
      return r;
    };
    this.moments = raw.map((m) => resolve(m)).sort((a, b) => a.start - b.start);
    this.byId = new Map(this.moments.map((m) => [m.id, m]));
    const margin = Number(this.agenda.margemFimMin ?? 0.25) * 60;
    for (const m of this.moments) {
      if (m.end > cycleSeconds - margin) {
        this.warnings.push(`"${m.id}" acaba no minuto ${(m.end / 60).toFixed(2)}, depois do limite (${((cycleSeconds - margin) / 60).toFixed(2)})`);
      }
    }
    for (const w of this.warnings) console.warn('[narrativa]', w);
    // Estado reutilizado (não aloca por frame).
    this._s = { active: false, phase: NADA, k: 0, u: 0, since: 0, before: true, after: false, m: null };
  }

  get(id) {
    return this.byId.get(id) || null;
  }

  // Estado do momento `id` no instante t (objeto reutilizado: ler logo).
  state(id, t) {
    const s = this._s;
    const m = this.byId.get(id);
    s.m = m;
    s.active = false;
    s.phase = NADA;
    s.k = 0;
    s.u = 0;
    s.since = 0;
    s.before = true;
    s.after = false;
    if (!m) return s;
    s.since = t - m.start;
    s.before = t < m.start;
    s.after = t >= m.end;
    if (s.before || s.after) {
      s.u = s.after ? 1 : 0;
      s.k = s.after ? 1 : 0;
      return s;
    }
    s.active = true;
    const total = Math.max(1e-6, m.end - m.start);
    s.u = (t - m.start) / total;
    if (t < m.actStart) {
      s.phase = ENTRADA;
      s.k = m.ent > 0 ? (t - m.start) / m.ent : 1;
    } else if (t < m.actEnd) {
      s.phase = ACAO;
      s.k = m.act > 0 ? (t - m.actStart) / m.act : 1;
    } else {
      s.phase = SAIDA;
      s.k = m.sai > 0 ? (t - m.actEnd) / m.sai : 1;
    }
    return s;
  }

  // Os eventos aleatórios estão suspensos entre a e b?
  pausedBetween(a, b) {
    for (const m of this.moments) if (m.pause && a < m.end && b > m.start) return true;
    return false;
  }

  // Momento guiado ativo (o mais recente que começou), ou null.
  activeAt(t) {
    let cur = null;
    for (const m of this.moments) if (t >= m.start && t < m.end) cur = m;
    return cur;
  }

  phaseName(t) {
    const m = this.activeAt(t);
    if (!m) return '';
    const s = this.state(m.id, t);
    return `${m.name} · ${PHASE_NAMES[s.phase]} ${Math.round(s.k * 100)}%`;
  }

  // Intervalos [início, fim] em que algo da narrativa "acontece" (para a
  // regra dos 30-60 s): as fases de entrada, ação e saída de cada momento.
  activitySpans() {
    return this.moments.filter((m) => m.params.contaComoAcontecimento !== false).map((m) => [m.start, m.end]);
  }

  // Condições usadas pela agenda ("requer" em eventos.json).
  condition(name, t) {
    switch (name) {
      case 'pastoresNasColinas': {
        const c = this.byId.get('colinas'), a = this.byId.get('anunciacao');
        return !!c && t >= c.actStart && (!a || t < a.start);
      }
      case 'pastoresNoLugar': {
        const f = this.byId.get('fogueira'), r = this.byId.get('retirada');
        return !!f && t >= f.start && (!r || t < r.start);
      }
      case 'rebanhoEmCena': {
        const c = this.byId.get('colinas'), r = this.byId.get('retirada');
        return !!c && t >= c.actStart && (!r || t < r.start);
      }
      case 'reisAteRetirada': {
        const k = this.byId.get('reis'), r = this.byId.get('retirada');
        return !!k && t >= k.actStart && (!r || t < r.start);
      }
      case 'reisNoLugar': {
        const k = this.byId.get('reis');
        return !!k && t >= k.actStart && t < k.end;
      }
      default:
        return true;
    }
  }
}

const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

// Pistas contínuas derivadas dos momentos (uma só fonte de verdade).
// Devolve { nome: (t) => valor }.
export function derivedTracks(nar) {
  const presence = (id, t) => {
    const s = nar.state(id, t);
    if (!s.active) return 0;
    if (s.phase === ENTRADA) return ease(s.k);
    if (s.phase === SAIDA) return 1 - ease(s.k);
    return 1;
  };
  // Grupo que chega com o momento `arrive` (entrada→1) e parte na `leave`.
  const group = (arrive, leave, arrivePhaseOnly) => (t) => {
    const a = nar.get(arrive), l = nar.get(leave);
    if (!a) return 0;
    if (t < a.start) return 0;
    const arriveEnd = arrivePhaseOnly ? a.actStart : a.end;
    if (t < arriveEnd) return ease((t - a.start) / Math.max(1e-6, arriveEnd - a.start));
    if (!l || t < l.start) return 1;
    if (t < l.end) return 1 - ease((t - l.start) / Math.max(1e-6, l.end - l.start));
    return 0;
  };
  // Bump suave (0→1→0) entre a e b (segundos).
  const bump = (t, a, b) => {
    if (t <= a || t >= b) return 0;
    const k = (t - a) / (b - a);
    const s = Math.sin(Math.PI * k);
    return s * s;
  };
  return {
    anjo: (t) => presence('anunciacao', t),
    // Clímax dos Reis: manjedoura e feixe no máximo durante alguns segundos.
    climax: (t) => {
      const r = nar.get('reis');
      if (!r) return 0;
      const [c0, c1] = Array.isArray(r.params.climaxSeg) ? r.params.climaxSeg : [r.act * 0.75, r.act * 0.9];
      const a = r.actStart + c0, b = r.actStart + c1;
      if (t < a - 5 || t > b + 7) return 0;
      if (t < a) return ease((t - (a - 5)) / 5);
      if (t <= b) return 1;
      return 1 - ease((t - b) / 7);
    },
    pastores: group('caminhada', 'retirada', false),
    magos: group('reis', 'retirada', true),
    reforcoEstrela: (t) => {
      let v = 0;
      const an = nar.get('anunciacao');
      if (an) v = Math.max(v, bump(t, an.start, an.actStart + an.act * 0.5));
      const r = nar.get('reis');
      if (r) {
        const [c0, c1] = Array.isArray(r.params.climaxSeg) ? r.params.climaxSeg : [r.act * 0.75, r.act * 0.9];
        v = Math.max(v, bump(t, r.actStart + c0 - 6, r.actStart + c1 + 6));
      }
      return v;
    },
  };
}
