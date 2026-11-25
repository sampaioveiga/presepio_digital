// Eventos "aleatórios" (estrela cadente, ovelha a pastar, burro a abanar as
// orelhas…), mas reproduzíveis: o ciclo é dividido em janelas de
// `intervaloSeg` e, em cada janela, um hash da semente decide se há evento,
// quando começa e os seus parâmetros. É uma função pura do tempo, como o
// resto da cena: a emenda fim→início não salta e saltar de minuto não estraga nada.
//
// A tecla E força um evento (para testar sem esperar).

import { clamp, hash01 } from './math.js';

class EventTrack {
  constructor(name, idx, cfg, seed, cycle) {
    this.name = name;
    this.enabled = cfg.ativo !== false;
    this.prob = clamp(Number(cfg.probabilidade ?? 0.5), 0, 1);
    this.dur = Math.max(0.1, Number(cfg.duracaoSeg ?? 2));
    // O número de janelas tem de dividir o ciclo exatamente.
    const interval = Math.max(this.dur * 1.2, Number(cfg.intervaloSeg ?? 60));
    this.slots = Math.max(1, Math.round(cycle / interval));
    this.slotLen = cycle / this.slots;
    const win = Array.isArray(cfg.minutos) ? cfg.minutos : [0, cycle / 60];
    this.winA = Number(win[0]) * 60;
    this.winB = Number(win[1]) * 60;
    this.salt = (seed * 7919 + idx * 104729) | 0;
    this.cycle = cycle;
    this.manualStart = -1;
    // Parâmetros da ocorrência atual (0..1), atualizados por at().
    this.r1 = 0;
    this.r2 = 0;
    this.r3 = 0;
  }

  _inWindow(t) {
    return this.winA <= this.winB ? t >= this.winA && t < this.winB : t >= this.winA || t < this.winB;
  }

  _startOf(slot) {
    if (hash01(this.salt, slot * 3) >= this.prob) return -1;
    const start = slot * this.slotLen + hash01(this.salt + 1, slot * 3 + 1) * (this.slotLen - this.dur);
    return this._inWindow(start) ? start : -1;
  }

  _setParams(seed) {
    this.r1 = hash01(this.salt + 2, seed);
    this.r2 = hash01(this.salt + 3, seed);
    this.r3 = hash01(this.salt + 4, seed);
  }

  // Progresso 0..1 do evento ativo no instante t, ou -1 se não houver.
  at(t) {
    if (this.manualStart >= 0) {
      const e = (t - this.manualStart + this.cycle) % this.cycle;
      if (e < this.dur) {
        this._setParams(Math.floor(this.manualStart * 1000));
        return e / this.dur;
      }
      this.manualStart = -1;
    }
    if (!this.enabled) return -1;
    const slot = Math.floor(t / this.slotLen) % this.slots;
    const start = this._startOf(slot);
    if (start < 0 || t < start || t >= start + this.dur) return -1;
    this._setParams(slot);
    return (t - start) / this.dur;
  }

  trigger(t) {
    this.manualStart = t;
  }
}

export class Events {
  constructor(cfg, seed, cycle) {
    this.tracks = new Map();
    let i = 0;
    for (const name of Object.keys(cfg || {})) {
      if (name.startsWith('_') || typeof cfg[name] !== 'object') continue;
      this.tracks.set(name, new EventTrack(name, i++, cfg[name], seed, cycle));
    }
    this.names = [...this.tracks.keys()];
    this._next = 0;
    this._dummy = { at: () => -1, r1: 0, r2: 0, r3: 0, enabled: false };
  }

  get(name) {
    return this.tracks.get(name) || this._dummy;
  }

  // Força o próximo tipo de evento (rotativo). Devolve o nome.
  triggerNext(t) {
    if (!this.names.length) return null;
    const name = this.names[this._next++ % this.names.length];
    this.tracks.get(name).trigger(t);
    return name;
  }

  // Lista dos eventos ativos (só para o debug, 4× por segundo).
  activeList(t) {
    const out = [];
    for (const [name, tr] of this.tracks) if (tr.at(t) >= 0) out.push(name);
    return out;
  }
}
