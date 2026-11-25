// Procissões: um grupo de figuras (pastores e ovelhas, ou Reis Magos) que
// entra por um lado do ecrã, caminha até junto da casota, fica e depois vai
// embora pelo mesmo lado.
//
// O progresso vem de uma pista da linha do tempo (0 = fora de cena,
// 1 = no lugar). Quando a pista desce, as figuras viram-se e saem.
// O passo (pernas, balanço) é uma função do tempo com amplitude
// proporcional à velocidade: parado = sem passo.

import { clamp, glowSprite, loopFrequency, scaleColor } from '../core/math.js';
import { OVELHA } from '../figures/animals.js';
import { buildFigure, drawFigure, figurePoint, figureStyle } from '../figures/figure.js';
import { VISITANTES } from '../figures/visitors.js';

const DEFS = { ...VISITANTES, ovelha: OVELHA };
const W_IDLE = loopFrequency(9);
const W_LUZ = loopFrequency(3);
const DM = 0.05; // minutos, para estimar a velocidade

const bump = (k) => {
  const s = Math.sin(Math.PI * k);
  return s * s;
};

// Larguras aproximadas (em alturas) para saber quando uma figura está fora do ecrã.
const WIDTH_K = { ovelha: 1.5, mago: 0.65, pastor: 0.55 };
const widthK = (name) => (name.startsWith('mago') ? WIDTH_K.mago : name.startsWith('pastor') ? WIDTH_K.pastor : WIDTH_K.ovelha);

export class Procession {
  constructor(cfg, timeline, events, cycleSeconds) {
    this.cfg = cfg || {};
    this.track = this.cfg.pista;
    this.fromRight = this.cfg.lado === 'direita';
    this.timeline = timeline;
    this.cycle = cycleSeconds;
    this.passoSeg = Number(this.cfg.passoSeg ?? 1.5);
    this.wStep = loopFrequency(this.passoSeg, cycleSeconds);
    this.evGraze = events.get('ovelhaPasta');
    this.members = (this.cfg.membros || [])
      .filter((m) => DEFS[m.figura])
      .map((m, i) => ({
        name: m.figura,
        fig: buildFigure(DEFS[m.figura]),
        x: Number(m.x ?? 0),
        y: Number(m.y ?? 1),
        h: Number(m.altura ?? 0.5),
        delay: clamp(Number(m.atraso ?? 0), 0, 0.9),
        phase: i * 1.7,
        pose: makePose(m.figura),
        sheepIdx: 0,
        // calculado em cada frame:
        px: 0,
        py: 0,
        hp: 0,
        flip: false,
        visible: false,
      }));
    let s = 0;
    for (const m of this.members) if (m.name === 'ovelha') m.sheepIdx = s++;
    this.sheepCount = s;
    // Ordem de desenho: de trás (y menor) para a frente.
    this.order = [...this.members].sort((a, b) => a.y - b.y);
    this._pt = [0, 0];
    this._shiftFor = -1;
    this.shift = 0;
  }

  setTheme(theme) {
    this.style = figureStyle(theme.figuras || {}, scaleColor);
    const L = theme.lanterna || {};
    this.lightCfg = L;
    this.light = glowSprite(128, L.cor || '#ffb347', [
      [0, 0.9],
      [0.15, 0.55],
      [0.45, 0.15],
      [1, 0],
    ]);
  }

  // Deslocamento até ficarem todos fora do ecrã (refeito se a casota mudar).
  _computeShift(layout) {
    let lo = Infinity, hi = -Infinity, maxW = 0;
    for (const m of this.members) {
      const px = layout.px(m.x);
      const w = layout.size(m.h) * widthK(m.name);
      lo = Math.min(lo, px);
      hi = Math.max(hi, px);
      maxW = Math.max(maxW, w);
    }
    this.shift = this.fromRight ? layout.W - lo + maxW : hi + maxW;
    this._shiftFor = layout.version;
  }

  _progress(p, delay) {
    return clamp((p - delay) / (1 - delay), 0, 1);
  }

  draw(ctx, t, layout) {
    if (!this.members.length) return;
    const minute = t / 60;
    const p = this.timeline.value(this.track, minute);
    const pPrev = this.timeline.value(this.track, minute - DM);
    const pNext = this.timeline.value(this.track, minute + DM);
    if (p <= 0 && pPrev <= 0 && pNext <= 0) return;
    if (this._shiftFor !== layout.version) this._computeShift(layout);

    const leaving = pNext < pPrev;
    const dir = this.fromRight ? 1 : -1; // sentido do "fora de cena"
    const kGraze = this.evGraze.at(t);
    const grazer = this.sheepCount ? Math.floor(this.evGraze.r1 * this.sheepCount) : -1;

    for (const m of this.members) {
      const q = this._progress(p, m.delay);
      const speed = Math.abs(this._progress(pNext, m.delay) - this._progress(pPrev, m.delay)) / (2 * DM);
      const hp = layout.size(m.h);
      m.hp = hp;
      m.px = layout.px(m.x) + dir * (1 - q) * this.shift;
      m.visible = q > 0 || speed > 0;
      // Quem vem da esquerda olha para a direita (sem espelhar), e vice-versa.
      m.flip = this.fromRight !== leaving;

      // Amplitude do passo: 0 parado, 1 a andar.
      const amp = clamp(speed / 0.04, 0, 1);
      const step = Math.sin(this.wStep * t + m.phase);
      const idle = (1 - amp) * Math.sin(W_IDLE * t + m.phase);
      m.py = layout.py(m.y) - amp * Math.abs(step) * hp * 0.012;

      const P = m.pose;
      if (m.name === 'ovelha') {
        P.pata1.rot = P.pata4.rot = amp * 0.35 * step;
        P.pata2.rot = P.pata3.rot = -amp * 0.35 * step;
        let head = 0.04 * idle;
        if (kGraze >= 0 && m.sheepIdx === grazer && q >= 1) head += 0.75 * bump(kGraze);
        P.cabeca.rot = head;
      } else if (m.name.startsWith('pastor')) {
        P.perna_tras.rot = amp * 0.3 * step;
        P.perna_frente.rot = -amp * 0.3 * step;
        P.braco.rot = amp * 0.06 * step;
        P.capa.rot = amp * 0.03 * step;
        P.cabeca.rot = 0.04 * idle;
      } else {
        // Magos: túnica até aos pés; os pés deslizam e a capa balança.
        P.pe_tras.dx = amp * 4 * step;
        P.pe_frente.dx = -amp * 4 * step;
        P.capa.rot = amp * 0.03 * step;
        P.cabeca.rot = 0.03 * idle;
      }
    }

    for (const m of this.order) {
      if (!m.visible) continue;
      // Brilho da lanterna, por trás da figura.
      if (m.fig.luz) this._drawLight(ctx, t, m);
      drawFigure(ctx, m.fig, this.style, m.px, m.py, m.hp, m.flip, m.pose);
    }
  }

  _drawLight(ctx, t, m) {
    const L = this.lightCfg;
    const I = Number(L.brilho ?? 0.8) * (1 + 0.08 * Math.sin(W_LUZ * t + m.phase));
    if (I <= 0.001) return;
    const pt = figurePoint(m.fig, m.fig.luz, m.px, m.py, m.hp, m.flip, this._pt);
    const R = m.hp * Number(L.raio ?? 0.45);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, I);
    ctx.drawImage(this.light, pt[0] - R, pt[1] - R, R * 2, R * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

function makePose(name) {
  const r = () => ({ rot: 0, dx: 0, dy: 0 });
  if (name === 'ovelha') return { pata1: r(), pata2: r(), pata3: r(), pata4: r(), cabeca: r() };
  if (name.startsWith('pastor')) return { perna_tras: r(), perna_frente: r(), braco: r(), capa: r(), cabeca: r() };
  return { pe_tras: r(), pe_frente: r(), capa: r(), cabeca: r() };
}
