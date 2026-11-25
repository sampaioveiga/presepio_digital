// Procissões: um grupo de figuras (pastores e ovelhas, ou Reis Magos) que
// entra por um lado do ecrã, caminha até junto da casota, fica e depois vai
// embora pelo mesmo lado.
//
// O progresso vem de uma pista da linha do tempo (0 = fora de cena,
// 1 = no lugar). Quando a pista desce, as figuras viram-se e saem.
//
// Com a "vida" (fase 1):
//   - andar:        balanço vertical a cada passo e ligeira rotação do corpo;
//   - seguimento:   cabeça, capa, cajado, lanterna e presentes seguem o passo
//                   com atraso e oscilação amortecida;
//   - profundidade: entram ao longe (pequenas, mais altas, azuladas, menos
//                   brilhantes, mais lentas) e aproximam-se continuamente;
//   - parallax:     o plano acompanha a profundidade (longe → casota);
//   - luz:          a lanterna tremeluz com ruído.
// Tudo continua a ser função do tempo do ciclo (saltos e modo rápido ok).

import { clamp, glowSprite, hash01, lerp, loopFrequency, scaleColor } from '../core/math.js';
import { Flicker, Noise } from '../core/noise.js';
import { CAMELO, CAO, OVELHA } from '../figures/animals.js';
import { buildFigure, drawFigure, figureStyle } from '../figures/figure.js';
import { VISITANTES } from '../figures/visitors.js';

const DEFS = { ...VISITANTES, ovelha: OVELHA, camelo: CAMELO, cao: CAO };
// Frequências (rad/s) com períodos que dividem o ciclo; calculadas no
// construtor, porque dependem da duração do ciclo (timeline.json).
let W_IDLE = 0;
let W_LUZ = 0;
const DM = 0.05; // minutos, para estimar a velocidade
const FOG_LEVELS = 12; // níveis de cor pré-calculados para a distância
const RING_TAPS = 3; // ecos do seguimento amortecido

const bump = (k) => {
  const s = Math.sin(Math.PI * k);
  return s * s;
};

// Larguras aproximadas (em alturas) para saber quando uma figura está fora do ecrã.
const kindOf = (name) =>
  name.startsWith('pastor') ? 'pastor' : name.startsWith('mago') ? 'mago' : name; // ovelha, camelo, cao
const WIDTH_K = { ovelha: 1.5, mago: 0.65, pastor: 0.55, camelo: 1.25, cao: 1.4 };
const widthK = (name) => WIDTH_K[kindOf(name)] ?? 1;
// Passo relativo ao das pessoas: o camelo dá passos mais lentos, o cão mais curtos.
const STEP_K = { camelo: 1.7, cao: 0.6, ovelha: 0.8 };

export class Procession {
  constructor(cfg, timeline, events, cycleSeconds, vida, seed) {
    W_IDLE = loopFrequency(9, cycleSeconds);
    W_LUZ = loopFrequency(3, cycleSeconds);
    this.cfg = cfg || {};
    this.vida = vida;
    this.track = this.cfg.pista;
    this.fromRight = this.cfg.lado === 'direita';
    this.timeline = timeline;
    this.cycle = cycleSeconds;
    this.passoSeg = Number(this.cfg.passoSeg ?? 1.5);
    this.wStep = loopFrequency(this.passoSeg, cycleSeconds);
    this.evGraze = events.get('ovelhaPasta');
    this.evDogRun = events.get('caoCorre');
    this.evDogTail = events.get('caoCauda');
    const salt = (seed | 0) + (this.fromRight ? 4000 : 3000);
    this.members = (this.cfg.membros || [])
      .filter((m) => DEFS[m.figura])
      .map((m, i) => ({
        name: m.figura,
        kind: kindOf(m.figura),
        fig: buildFigure(DEFS[m.figura]),
        x: Number(m.x ?? 0),
        y: Number(m.y ?? 1),
        h: Number(m.altura ?? 0.5),
        delay: clamp(Number(m.atraso ?? 0), 0, 0.9),
        phase: i * 1.7 + hash01(salt, i) * 2,
        wStep: loopFrequency(this.passoSeg * (STEP_K[kindOf(m.figura)] ?? 1), cycleSeconds),
        stepK: STEP_K[kindOf(m.figura)] ?? 1,
        tailWob: new Noise(salt + i * 17 + 13, 0.35, cycleSeconds, 2),
        pose: makePose(m.figura),
        sheepIdx: 0,
        stepNoise: new Noise(salt + i * 17, this.passoSeg * 6, cycleSeconds),
        idleNoise: new Noise(salt + i * 17 + 5, 9 * (0.8 + 0.4 * hash01(salt + 1, i)), cycleSeconds, 2),
        flicker: new Flicker(salt + i * 17 + 9, cycleSeconds),
        // calculado em cada frame:
        px: 0,
        py: 0,
        hp: 0,
        depth: 1,
        flip: false,
        visible: false,
      }));
    let s = 0;
    for (const m of this.members) if (m.name === 'ovelha') m.sheepIdx = s++;
    this.sheepCount = s;
    this.order = [...this.members];
    this._shiftFor = -1;
    this.shift = 0;
    this.director = null; // definido pela narrativa (pastores, Reis)
    this.hills = null;
    this.groupX = this.members.length ? this.members.reduce((a, m) => a + m.x, 0) / this.members.length : 0;
    this.fogStyles = [];
  }

  setTheme(theme) {
    const fig = theme.figuras || {};
    this.style = figureStyle(fig, scaleColor);
    // Perspetiva atmosférica: estilos pré-calculados por nível de distância.
    const D = this.vida.p('profundidade');
    const fogHex = D.corNevoa || '#1b2b58';
    const fogK = Number(D.nevoaLonge ?? 0.5);
    const fogB = Number(D.brilhoLonge ?? 0.65);
    this.fogStyles = [];
    for (let i = 0; i < FOG_LEVELS; i++) {
      const near = i / (FOG_LEVELS - 1); // 0 = longe, 1 = perto
      this.fogStyles.push(
        figureStyle(fig, scaleColor, { cor: fogHex, k: fogK * (1 - near), brilho: lerp(fogB, 1, near) }),
      );
    }
    const L = theme.lanterna || {};
    this.lightCfg = L;
    this.light = glowSprite(128, L.cor || '#ffb347', [
      [0, 0.9],
      [0.15, 0.55],
      [0.45, 0.15],
      [1, 0],
    ]);
    this.lightWide = glowSprite(128, L.cor || '#ffb347', [
      [0, 0.4],
      [0.3, 0.15],
      [0.7, 0.03],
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

  // Amplitude do passo (0 parado, 1 a andar) de um membro no instante tt.
  _amp(m, tt) {
    const mm = tt / 60;
    const a = this._progress(this._pv(mm + DM), m.delay);
    const b = this._progress(this._pv(mm - DM), m.delay);
    return clamp(Math.abs(a - b) / (2 * DM) / 0.04, 0, 1);
  }

  // Progresso do grupo no minuto mm: do "realizador" (narrativa) ou da pista.
  _pv(mm) {
    return this.director ? this.director.progress(mm * 60) : this.timeline.value(this.track, mm);
  }

  // Fase do passo; com variação, o ritmo deriva um pouco.
  _stepPhase(m, tt, organic) {
    return m.wStep * tt + m.phase + (organic ? 0.6 * m.stepNoise.at(tt) : 0);
  }

  draw(ctx, t, layout) {
    if (!this.members.length) return;
    const v = this.vida;
    const minute = t / 60;
    const p = this._pv(minute);
    const pPrev = this._pv(minute - DM);
    const pNext = this._pv(minute + DM);
    // Com realizador, é ele quem diz se o grupo está em cena (e com que opacidade).
    const alpha = this.director ? this.director.presence(t) : 1;
    if (alpha <= 0.002) return;
    if (!this.director && p <= 0 && pPrev <= 0 && pNext <= 0) return;
    if (this._shiftFor !== layout.version) this._computeShift(layout);

    const organic = v.is('variacao');
    const walkOn = v.is('andar');
    const followOn = v.is('seguimento');
    const depthOn = v.is('profundidade');
    const plxOn = v.is('parallax');
    const A = v.p('andar');
    const F = v.p('seguimento');
    const D = v.p('profundidade');
    const slowFar = depthOn ? Math.max(1, Number(D.lentidaoLonge ?? 1.5)) : 1;
    const fLonge = v.planeFactor('longe');
    const fCasota = v.planeFactor('casota');

    const leaving = pNext < pPrev;
    const dir = this.fromRight ? 1 : -1; // sentido do "fora de cena"
    const kGraze = this.evGraze.at(t);
    const grazer = this.sheepCount ? Math.floor(this.evGraze.r1 * this.sheepCount) : -1;

    for (const m of this.members) {
      const q = this._progress(p, m.delay);
      const amp = this._amp(m, t);
      m.visible = this.director ? true : q > 0 || amp > 0;
      if (!m.visible) continue;

      // Ao longe anda-se "mais devagar" (perspetiva): x segue u = 1-(1-q)^k.
      const u = 1 - Math.pow(1 - q, slowFar);
      m.depth = depthOn ? u : 1;
      const scale = depthOn ? lerp(Number(D.escalaLonge ?? 0.55), 1, m.depth) : 1;
      const hp = layout.size(m.h) * scale;
      m.hp = hp;
      const raise = depthOn ? (1 - m.depth) * Number(D.elevacaoLonge ?? 0.1) * layout.ch : 0;
      const plx = plxOn ? lerp(fLonge, fCasota, m.depth) : 0;
      if (this.hills && this.cfg.origem === 'colinas') {
        // Origem nas colinas: o grupo, encolhido, está sobre a crista.
        const C = this.cfg.colinas || {};
        const far = Number(C.escala ?? 0.5);
        const fx = layout.px(Number(C.x ?? -0.75) + (m.x - this.groupX) * far * Number(C.espalhar ?? 0.8));
        const fy = this.hills.surfaceY(fx, layout) + layout.ch * 0.004;
        m.px = lerp(fx, layout.px(m.x), u) + v.camX * plx;
        m.py = lerp(fy, layout.py(m.y), u) + v.camY * plx;
        m.hp = layout.size(m.h) * (depthOn ? lerp(far, 1, m.depth) : 1);
      } else {
        m.px = layout.px(m.x) + dir * (1 - u) * this.shift + v.camX * plx;
        m.py = layout.py(m.y) - raise + v.camY * plx;
      }
      // Quem vem da esquerda olha para a direita (sem espelhar), e vice-versa.
      m.flip = this.fromRight !== leaving;

      const heavy =
        m.kind === 'mago' ? Number(A.pesoMagos ?? 1.5) : m.kind === 'camelo' ? Number(A.pesoCamelos ?? 2) : 1;

      // Cão: de vez em quando dá uma corrida curta para fora e volta.
      let run = 0;
      if (m.kind === 'cao' && q >= 1) {
        const kr = this.evDogRun.at(t);
        if (kr >= 0) {
          const range = layout.cw * Number(this.cfg.corridaCao ?? 0.25) * (0.6 + 0.4 * this.evDogRun.r2);
          m.px += dir * range * Math.sin(Math.PI * kr);
          const vel = Math.cos(Math.PI * kr); // >0 a afastar-se, <0 a voltar
          run = clamp(Math.abs(vel) * 3, 0, 1) * Math.min(1, Math.sin(Math.PI * kr) * 6);
          // Vira-se para onde corre.
          m.flip = vel > 0 ? !this.fromRight : this.fromRight;
        }
      }
      const phase = this._stepPhase(m, t, organic) + (run > 0 ? t * 6 : 0);
      const step = Math.sin(phase);
      const gait = Math.max(amp, run);
      const idle = (1 - amp) * (organic ? m.idleNoise.at(t) : Math.sin(W_IDLE * t + m.phase));

      // Corpo: sobe e desce a cada passo e inclina ligeiramente.
      const P = m.pose;
      const body = P._corpo;
      body.sy = 1;
      if (walkOn) {
        body.dy = -amp * Math.abs(step) * Number(A.balanco ?? 0.022) * heavy * m.fig.height;
        body.rot = amp * Number(A.rotacaoTronco ?? 0.035) * Math.sin(phase + 0.6) * (m.kind === 'ovelha' ? 0.5 : 1);
      } else {
        body.dy = 0;
        body.rot = 0;
        // Como no marco 2: o balanço vai para a posição.
        m.py -= amp * Math.abs(step) * hp * 0.012;
      }

      // Elementos secundários: seguem o passo com atraso e ecos amortecidos.
      let sec = 0;
      if (followOn) {
        const lag = Number(F.atrasoSeg ?? 0.22) * heavy;
        const tau = Math.max(0.05, Number(F.amortecimentoSeg ?? 1.4));
        const half = (this.passoSeg * m.stepK) / 2;
        let wsum = 0;
        for (let k = 0; k < RING_TAPS; k++) {
          const tt = t - lag - k * half;
          const w = Math.exp((-k * half) / tau);
          // Meio passo antes a fase estava invertida: o sinal alternado
          // realinha os ecos, que continuam a oscilar quando a figura para.
          sec += w * this._amp(m, tt) * Math.sin(this._stepPhase(m, tt, organic)) * (k % 2 ? -1 : 1);
          wsum += w;
        }
        sec = (sec / wsum) * Number(F.intensidade ?? 1);
      }

      if (m.kind === 'camelo') {
        // Passo travado: as patas do mesmo lado andam juntas.
        P.pata_t1.rot = P.pata_f1.rot = amp * 0.24 * step;
        P.pata_t2.rot = P.pata_f2.rot = -amp * 0.24 * step;
        // Pescoço avança e recua a cada passo; a carga balança com atraso.
        P.pescoco.rot = 0.05 * idle + amp * 0.05 * Math.sin(2 * phase) + 0.04 * sec;
        P.carga.rot = followOn ? 0.12 * sec : amp * 0.05 * step;
        P.manta.rot = followOn ? 0.03 * sec : 0;
        P.cauda.rot = 0.15 * idle + 0.1 * sec;
      } else if (m.kind === 'cao') {
        // Trote: patas em diagonal.
        P.pata1.rot = P.pata4.rot = gait * 0.45 * step;
        P.pata2.rot = P.pata3.rot = -gait * 0.45 * step;
        if (walkOn) body.dy = -gait * Math.abs(step) * 0.03 * m.fig.height;
        // Cauda: abana sempre um pouco; abana muito em ocasiões.
        const kt = this.evDogTail.at(t);
        const wag = 0.25 + (kt >= 0 ? 0.6 * bump(kt) : 0) + 0.3 * gait;
        P.cauda.rot = wag * m.tailWob.at(t) * 1.4;
        P.cabeca.rot = 0.08 * idle + 0.05 * sec - 0.1 * run;
      } else if (m.kind === 'ovelha') {
        P.pata1.rot = P.pata4.rot = amp * 0.35 * step;
        P.pata2.rot = P.pata3.rot = -amp * 0.35 * step;
        let head = 0.04 * idle + 0.06 * sec;
        if (kGraze >= 0 && m.sheepIdx === grazer && q >= 1) head += 0.75 * bump(kGraze);
        P.cabeca.rot = head;
      } else if (m.kind === 'pastor') {
        P.perna_tras.rot = amp * 0.3 * step;
        P.perna_frente.rot = -amp * 0.3 * step;
        P.braco.rot = followOn ? 0.1 * sec : amp * 0.06 * step;
        P.capa.rot = followOn ? -0.06 * sec : amp * 0.03 * step;
        P.cabeca.rot = 0.04 * idle + 0.04 * sec;
        if (P.cordeiro) {
          // O cordeiro aos ombros balança com atraso; o braço quase não mexe.
          P.cordeiro.rot = 0.02 * idle + (followOn ? 0.07 * sec : amp * 0.03 * step);
          P.braco.rot = 0.3 * P.braco.rot;
        }
      } else {
        // Magos: túnica até aos pés; os pés deslizam e a capa balança.
        P.pe_tras.dx = amp * 4 * step;
        P.pe_frente.dx = -amp * 4 * step;
        P.capa.rot = followOn ? -0.05 * sec : amp * 0.03 * step;
        P.braco.rot = followOn ? 0.05 * sec : 0;
        P.cabeca.rot = 0.03 * idle + 0.03 * sec;
      }
    }

    // O realizador ajusta poses (dormir, acordar, fogueira…).
    if (this.director) for (const m of this.members) if (m.visible) this.director.apply(m, t, layout, this);

    // De trás para a frente: primeiro os mais longe, depois por y.
    insertionSort(this.order, byDepth);
    const target = this.director && this.director.target ? this.director.target(ctx, t, layout) : ctx;
    target.globalAlpha = alpha;
    for (const m of this.order) {
      if (!m.visible) continue;
      const style = depthOn ? this.fogStyles[Math.round(m.depth * (FOG_LEVELS - 1))] : this.style;
      if (m.fig.luz) this._drawLight(target, t, m, v, alpha);
      target.globalAlpha = alpha;
      drawFigure(target, m.fig, style, m.px, m.py, m.hp, m.flip, m.pose);
    }
    target.globalAlpha = 1;
    if (this.director && this.director.after) this.director.after(ctx, t, layout, target, this);
  }

  // Ponto da figura no ecrã, seguindo a pose do grupo `group` (pivô `pivot`)
  // e o corpo. Escreve em this._lx, this._ly.
  pointOf(m, pt, group, pivot) {
    const fig = m.fig;
    const s = m.hp / fig.height;
    let x = pt[0], y = pt[1];
    const g = group && m.pose[group];
    if (g && g.rot) {
      const c = Math.cos(g.rot), n = Math.sin(g.rot);
      const dx = x - pivot[0], dy = y - pivot[1];
      x = pivot[0] + dx * c - dy * n;
      y = pivot[1] + dx * n + dy * c;
    }
    const b = m.pose._corpo;
    if (b) {
      y *= b.sy || 1;
      const c = Math.cos(b.rot || 0), n = Math.sin(b.rot || 0);
      const xx = x * c - y * n + (b.dx || 0);
      y = x * n + y * c + (b.dy || 0);
      x = xx;
    }
    this._lx = m.px + x * s * (m.flip ? -1 : 1);
    this._ly = m.py + y * s;
  }

  // Posição da luz da lanterna, seguindo o braço e o corpo.
  _lightPoint(m) {
    const fig = m.fig;
    const s = m.hp / fig.height;
    let x = fig.luz[0], y = fig.luz[1];
    const arm = m.pose.braco;
    if (arm && arm.rot) {
      const px = 2, py = -66; // pivô do braço (visitors.js)
      const c = Math.cos(arm.rot), n = Math.sin(arm.rot);
      const dx = x - px, dy = y - py;
      x = px + dx * c - dy * n;
      y = py + dx * n + dy * c;
    }
    const b = m.pose._corpo;
    if (b) {
      y *= b.sy || 1;
      const c = Math.cos(b.rot || 0), n = Math.sin(b.rot || 0);
      const xx = x * c - y * n + (b.dx || 0);
      y = x * n + y * c + (b.dy || 0);
      x = xx;
    }
    this._lx = m.px + x * s * (m.flip ? -1 : 1);
    this._ly = m.py + y * s;
  }

  _drawLight(ctx, t, m, v, alpha = 1) {
    const L = this.lightCfg;
    const flick = v.is('luz')
      ? 1 + Number(v.p('luz').tremeluzir ?? 0.09) * 1.3 * m.flicker.at(t)
      : 1 + 0.08 * Math.sin(W_LUZ * t + m.phase);
    const far = v.is('profundidade') ? lerp(Number(v.p('profundidade').brilhoLonge ?? 0.65), 1, m.depth) : 1;
    const I = Number(L.brilho ?? 0.8) * flick * far * alpha;
    if (I <= 0.001) return;
    this._lightPoint(m);
    const R = m.hp * Number(L.raio ?? 0.45);
    ctx.globalCompositeOperation = 'lighter';
    if (v.is('brilhoLargo')) {
      const bl = v.p('brilhoLargo');
      const RW = R * Number(bl.raio ?? 2.4);
      ctx.globalAlpha = Math.min(1, I * Number(bl.intensidade ?? 0.35));
      ctx.drawImage(this.lightWide, this._lx - RW, this._ly - RW, RW * 2, RW * 2);
    }
    ctx.globalAlpha = Math.min(1, I);
    ctx.drawImage(this.light, this._lx - R, this._ly - R, R * 2, R * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

// Ordenação estável e sem alocar: mais longe primeiro; depois por y.
function byDepth(a, b) {
  const da = Math.round(a.depth * 20), db = Math.round(b.depth * 20);
  return da !== db ? da - db : a.y - b.y;
}

// Ordenação no próprio array (poucas figuras; não aloca).
function insertionSort(a, cmp) {
  for (let i = 1; i < a.length; i++) {
    const x = a[i];
    let j = i - 1;
    while (j >= 0 && cmp(a[j], x) > 0) {
      a[j + 1] = a[j];
      j--;
    }
    a[j + 1] = x;
  }
}

function makePose(name) {
  const r = () => ({ rot: 0, dx: 0, dy: 0, sy: 1 });
  const kind = kindOf(name);
  if (kind === 'ovelha') return { _corpo: r(), pata1: r(), pata2: r(), pata3: r(), pata4: r(), cabeca: r() };
  if (kind === 'cao') return { _corpo: r(), pata1: r(), pata2: r(), pata3: r(), pata4: r(), cabeca: r(), cauda: r() };
  if (kind === 'camelo') {
    return { _corpo: r(), pata_t1: r(), pata_t2: r(), pata_f1: r(), pata_f2: r(), pescoco: r(), carga: r(), manta: r(), cauda: r() };
  }
  if (kind === 'pastor') {
    const p = { _corpo: r(), perna_tras: r(), perna_frente: r(), braco: r(), capa: r(), cabeca: r() };
    if (name === 'pastor3') {
      p.cordeiro = r();
      p.flauta = r();
      p.flauta.dx = -1e5; // escondida até tocar
    }
    return p;
  }
  return { _corpo: r(), pe_tras: r(), pe_frente: r(), capa: r(), braco: r(), cabeca: r() };
}
