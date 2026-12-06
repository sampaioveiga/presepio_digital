// Aves noturnas:
//   - Coruja pousada na casota (plano da casota: não tem parallax). Respira,
//     mexe a cabeça devagar e, em ocasiões, pisca os olhos (corujaPisca),
//     vira a cabeça (corujaVira) ou sacode as asas (corujaAsas).
//   - Bando de pássaros ao longe (bandoAves): 5 a 9 silhuetas em "V" que
//     atravessam a parte alta do céu, pequenas e esbatidas, a bater as asas.
// Tudo é função do tempo do ciclo; o bando usa a semente do evento.

import { TAU, clamp, hash01, lerp, mixColor, scaleColor } from '../core/math.js';
import { Wobble, gesture } from '../core/noise.js';
import { CORUJA } from '../figures/animals.js';
import { buildFigure, drawFigure, figureStyle } from '../figures/figure.js';

const MAX_BIRDS = 9;

export class NightBirds {
  constructor(scene, events, vida, seed, cycleSeconds) {
    this.vida = vida;
    this.owlCfg = scene.coruja || {};
    this.flockCfg = scene.bandoAves || {};
    this.owl = buildFigure(CORUJA);
    const r = () => ({ rot: 0, dx: 0, dy: 0, sy: 1 });
    this.pose = { _corpo: r(), cabeca: r(), olhos: r(), asa_esq: r(), asa_dir: r() };
    this.evBlink = events.get('corujaPisca');
    this.evTurn = events.get('corujaVira');
    this.evWings = events.get('corujaAsas');
    this.evFlock = events.get('bandoAves');
    this.evFly = events.get('corujaVoa');
    this.wHead = new Wobble(seed + 801, 9, cycleSeconds, { warp: 1.2, ampMod: 0.4 });
    this.wBreath = new Wobble(seed + 802, 4.2, cycleSeconds, { warp: 0.6, ampMod: 0.25 });
    // Formação do bando: posições relativas fixas (sorteadas uma vez).
    this.birds = [];
    for (let i = 0; i < MAX_BIRDS; i++) {
      const row = Math.ceil(i / 2);
      const side = i === 0 ? 0 : i % 2 ? 1 : -1;
      this.birds.push({
        dx: -row * (1 + 0.3 * hash01(seed + 811, i)), // para trás (unidades: tamanho do pássaro)
        dy: side * row * (0.7 + 0.4 * hash01(seed + 812, i)),
        phase: hash01(seed + 813, i) * TAU,
        speed: 0.9 + 0.25 * hash01(seed + 814, i),
      });
    }
    // Um pássaro em "V" (asas), desenhado com traço.
    this.birdPath = new Path2D('M -1 0 Q -0.5 -0.45 0 0 Q 0.5 -0.45 1 0');
  }

  setTheme(theme) {
    this.style = figureStyle(theme.figuras || {}, scaleColor);
    const a = theme.aves || {};
    // Pássaros ao longe: cor do tema misturada com a névoa da profundidade.
    const fog = this.vida.p('profundidade').corNevoa || '#1b2b58';
    this.birdColor = mixColor(a.cor || '#9aa6c0', fog, Number(a.nevoa ?? 0.35), Number(a.brilho ?? 0.8));
  }

  _drawOwl(ctx, t, layout) {
    const c = this.owlCfg;
    if (c.mostrar === false) return;
    const P = this.pose;
    const org = this.vida.is('variacao');
    // Cabeça: deriva lenta; ocasionalmente vira-se bem para um lado.
    let head = 0.06 * (org ? this.wHead.at(t) : Math.sin(t * 0.7));
    let headDx = 0;
    const kt = this.evTurn.at(t);
    if (kt >= 0) {
      const side = this.evTurn.r1 < 0.5 ? -1 : 1;
      const g = gesture(kt, 0.2, 0.25, 0.15) * side;
      head += 0.18 * g;
      headDx = 1.6 * g;
    }
    P.cabeca.rot = head;
    P.cabeca.dx = headDx;
    // Piscar: os olhos fecham (escala vertical) muito depressa.
    const kb = this.evBlink.at(t);
    P.olhos.sy = kb >= 0 ? clamp(Math.abs(Math.cos(Math.PI * kb * (this.evBlink.r1 < 0.4 ? 2 : 1))), 0.08, 1) : 1;
    // Asas: sacudidela rápida.
    const kw = this.evWings.at(t);
    const flap = kw >= 0 ? 0.35 * Math.sin(kw * TAU * 3) * Math.sin(Math.PI * kw) : 0;
    P.asa_esq.rot = flap;
    P.asa_dir.rot = -flap;
    P._corpo.sy = this.vida.is('respiracao')
      ? 1 + 1.5 * Number(this.vida.p('respiracao').amplitude ?? 0.012) * (0.5 + 0.5 * this.wBreath.at(t))
      : 1;

    let x = layout.px(c.x ?? 0.82);
    let y = layout.py(c.y ?? 0.02);
    const h = layout.size(c.altura ?? 0.12);
    // Levanta voo: sobe num arco para fora, desaparece, e volta ao telhado.
    const kf = this.evFly.at(t);
    let alpha = 1;
    if (kf >= 0) {
      const away = kf < 0.5 ? kf / 0.42 : (1 - kf) / 0.42; // 0 no telhado, ≥1 longe
      const a = Math.min(1, away);
      const e = a * a * (3 - 2 * a);
      const dir = this.evFly.r1 < 0.5 ? 1 : -1;
      // Primeiro mergulha por trás do telhado (fica escondida pela máscara
      // da casota), depois sobe para longe.
      x += dir * layout.W * 0.28 * e;
      y += h * 1.1 * Math.sin(Math.PI * Math.min(1, e * 2.2)) - layout.H * 0.22 * e * e;
      alpha = 1 - clamp((away - 0.8) / 0.2, 0, 1);
      if (away > 0.02) {
        // Asas abertas a bater; corpo inclinado no sentido do voo.
        const flap = Math.sin(t * 13);
        P.asa_esq.rot = -1.35 + 0.55 * flap;
        P.asa_dir.rot = 1.35 - 0.55 * flap;
        P._corpo.rot = 0.25 * dir * Math.min(1, away * 3);
        P.olhos.sy = 1;
      }
    } else P._corpo.rot = 0;
    // Posição da coruja (as personagens da casota olham para ela).
    this.owlX = x;
    this.owlY = y - h * 0.5;
    this.owlOn = alpha > 0.3;
    if (alpha <= 0.01) return;
    const flying = kf >= 0 && this._mask;
    if (flying) {
      ctx.save();
      this._mask.clipOutside(ctx, layout);
    }
    ctx.globalAlpha = alpha;
    drawFigure(ctx, this.owl, this.style, x, y, h, false, P);
    ctx.globalAlpha = 1;
    if (flying) ctx.restore();
  }

  _drawFlock(ctx, t, layout, skyVisible) {
    const k = this.evFlock.at(t);
    if (k < 0 || skyVisible < 0.2 || this.flockCfg.mostrar === false) return;
    const ev = this.evFlock;
    const v = this.vida;
    const n = 5 + Math.floor(ev.r1 * (MAX_BIRDS - 4));
    const size = layout.H * Number(this.flockCfg.tamanho ?? 0.012) * (0.8 + 0.4 * ev.r3);
    const goRight = ev.r2 < 0.5;
    // Atravessa o ecrã todo, na parte alta do céu (nunca sobre a casota).
    const top = layout.H * 0.06;
    const bottom = Math.max(top + 10, Math.min(layout.cy - layout.ch * 0.25, layout.horizonY * 0.45));
    const y0 = lerp(top, bottom, ev.r3);
    const span = layout.W + size * 30;
    const kk = k * k * (3 - 2 * k) * 0.3 + k * 0.7; // arranque/chegada suaves
    const xLead = goRight ? -size * 15 + span * kk : layout.W + size * 15 - span * kk;
    const climb = (ev.r1 - 0.5) * layout.H * 0.08 * k; // sobe/desce ligeiramente
    const fade = clamp(Math.min(k, 1 - k) * 8, 0, 1) * Math.min(1, skyVisible);
    const f = v.is('parallax') ? v.planeFactor('longe') : 0;

    ctx.strokeStyle = this.birdColor;
    ctx.lineCap = 'round';
    ctx.globalAlpha = fade;
    for (let i = 0; i < n; i++) {
      const b = this.birds[i];
      const bx = xLead + (goRight ? 1 : -1) * b.dx * size * 1.8 + v.camX * f;
      const by = y0 + climb + b.dy * size * 1.4 + v.camY * f;
      const flap = Math.sin(t * 7 * b.speed + b.phase); // bater de asas
      const sy = 0.35 + 0.65 * (0.5 + 0.5 * flap);
      ctx.setTransform(size, 0, 0, size * sy * (flap > 0 ? 1 : -0.6), bx, by);
      ctx.lineWidth = 0.28;
      ctx.stroke(this.birdPath);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  drawSky(ctx, t, layout, skyVisible) {
    this._drawFlock(ctx, t, layout, skyVisible);
  }

  drawOwl(ctx, t, layout, mask) {
    this.owlOn = false;
    this._mask = mask;
    this._drawOwl(ctx, t, layout);
  }
}
