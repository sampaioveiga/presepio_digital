// Modo de calibração (projection mapping).
//
// - Quatro cantos arrastáveis (no ecrã) corrigem a perspetiva: o canvas da
//   cena recebe um `matrix3d` calculado por homografia.
// - Um retângulo arrastável (na cena) marca a casota real; todas as figuras
//   se posicionam em relação a ele.
// - M alterna o que se edita: casota → máscara (polígono que recorta as
//   figuras que passam por trás e marca o telhado) → aberturas (porta/janela
//   por onde sai a luz da manjedoura). Pontos arrastáveis; A acrescenta um
//   ponto, Delete apaga, N cria uma abertura nova. Tudo em unidades da casota.
// - S grava em config/calibration.json através do servidor local; se não for
//   possível (overlay ativo, servidor sem escrita), descarrega o JSON.

import { DEFAULT_CALIBRATION } from '../core/config.js';
import { apply, invert, isConvex, rectToQuad, toCssMatrix3d } from './homography.js';

const SELECTABLE = [
  { kind: 'canto', i: 0, label: 'Canto 1 (superior esquerdo)' },
  { kind: 'canto', i: 1, label: 'Canto 2 (superior direito)' },
  { kind: 'canto', i: 2, label: 'Canto 3 (inferior direito)' },
  { kind: 'canto', i: 3, label: 'Canto 4 (inferior esquerdo)' },
  { kind: 'casota', h: 'mover', label: 'Casota (mover)' },
  { kind: 'casota', h: 'tl', label: 'Casota: canto superior esquerdo' },
  { kind: 'casota', h: 'tr', label: 'Casota: canto superior direito' },
  { kind: 'casota', h: 'br', label: 'Casota: canto inferior direito' },
  { kind: 'casota', h: 'bl', label: 'Casota: canto inferior esquerdo' },
];

const CORNER_HIT = 34; // px de ecrã
const HANDLE_HIT = 26;
const MIN_SIZE = 0.02;

const r4 = (v) => Math.round(v * 10000) / 10000;

function sanitize(data) {
  const d = structuredClone(DEFAULT_CALIBRATION);
  const ok = (v) => typeof v === 'number' && Number.isFinite(v);
  if (Array.isArray(data?.cantos) && data.cantos.length === 4 && data.cantos.every((c) => Array.isArray(c) && ok(c[0]) && ok(c[1]))) {
    d.cantos = data.cantos.map((c) => [c[0], c[1]]);
  }
  const c = data?.casota;
  if (c && ok(c.x) && ok(c.y) && ok(c.w) && ok(c.h) && c.w > 0 && c.h > 0) {
    d.casota = { x: c.x, y: c.y, w: c.w, h: c.h };
  }
  const isPt = (p) => Array.isArray(p) && p.length === 2 && ok(p[0]) && ok(p[1]);
  if (Array.isArray(data?.mascara) && data.mascara.length >= 3 && data.mascara.every(isPt)) {
    d.mascara = data.mascara.map((p) => [p[0], p[1]]);
  }
  if (Array.isArray(data?.aberturas)) {
    d.aberturas = data.aberturas
      .filter((o) => o && Array.isArray(o.pontos) && o.pontos.length >= 3 && o.pontos.every(isPt))
      .map((o, i) => ({ id: String(o.id || `abertura${i + 1}`), pontos: o.pontos.map((p) => [p[0], p[1]]) }));
  }
  return d;
}

export class Calibration {
  constructor({ canvas, overlay, help, W, H, data, onChange, toast }) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.octx = overlay.getContext('2d');
    this.help = help;
    this.W = W;
    this.H = H;
    this.onChange = onChange;
    this.toast = toast;

    this.saved = sanitize(data);
    this._load(this.saved);
    this.active = false;
    this.sel = 0;
    this.drag = null;
    this.dirty = false;
    this.showHelp = true;
    this.mode = 'casota'; // casota | mascara | aberturas
    this.pt = 0; // ponto selecionado (máscara) ou índice global (aberturas)

    window.addEventListener('resize', () => this.applyTransform());
    overlay.addEventListener('pointerdown', (e) => this._down(e));
    overlay.addEventListener('pointermove', (e) => this._move(e));
    overlay.addEventListener('pointerup', (e) => this._up(e));
    overlay.addEventListener('pointercancel', (e) => this._up(e));

    this.applyTransform();
  }

  _load(d) {
    this.corners = d.cantos.map((c) => [c[0], c[1]]);
    this.casota = { ...d.casota };
    this.mask = d.mascara.map((p) => p.slice());
    this.openings = d.aberturas.map((o) => ({ id: o.id, pontos: o.pontos.map((p) => p.slice()) }));
    this._emit();
  }

  _emit() {
    this.onChange(this.casota, this.mask, this.openings);
  }

  // ---------- máscara e aberturas (unidades da casota ↔ píxeis) ----------

  _uToPx([u, v]) {
    const { L, T, R, B } = this._casotaPx();
    return [L + u * (R - L), T + v * (B - T)];
  }

  _pxToU(px, py) {
    const { L, T, R, B } = this._casotaPx();
    return [r4((px - L) / (R - L)), r4((py - T) / (B - T))];
  }

  // Lista de pontos editáveis no modo atual: [{ list, i }].
  _editPoints() {
    if (this.mode === 'mascara') return this.mask.map((_, i) => ({ list: this.mask, i }));
    if (this.mode === 'aberturas') {
      const out = [];
      this.openings.forEach((o, oi) => o.pontos.forEach((_, i) => out.push({ list: o.pontos, i, oi })));
      return out;
    }
    return [];
  }

  _pointsChanged() {
    this.dirty = true;
    this._emit();
    this._updateHelp();
  }

  // ---------- transformação ----------

  applyTransform() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.vw = vw;
    this.vh = vh;
    const q = this.corners.map(([x, y]) => [x * vw, y * vh]);
    this.m = rectToQuad(this.W, this.H, q);
    this.inv = invert(this.m);
    this.canvas.style.transform = toCssMatrix3d(this.m);

    const dpr = window.devicePixelRatio || 1;
    const ow = Math.round(vw * dpr), oh = Math.round(vh * dpr);
    if (this.overlay.width !== ow || this.overlay.height !== oh) {
      this.overlay.width = ow;
      this.overlay.height = oh;
    }
    this.overlay.style.width = vw + 'px';
    this.overlay.style.height = vh + 'px';
    this.dpr = dpr;
    this.drawOverlay();
  }

  toScene(sx, sy) {
    return this.inv ? apply(this.inv, sx, sy) : [sx, sy];
  }

  toScreen(x, y) {
    return apply(this.m, x, y);
  }

  // ---------- ativar / desativar ----------

  toggle() {
    this.active ? this.exit() : this.enter();
  }

  enter() {
    this.active = true;
    document.body.classList.add('calibrando');
    this.drawOverlay();
    this._updateHelp();
  }

  exit() {
    this.active = false;
    this.drag = null;
    document.body.classList.remove('calibrando');
    this.drawOverlay();
    this._updateHelp();
    if (this.dirty) this.toast('Calibração NÃO gravada — volte a C e carregue em S para gravar.', 5000);
  }

  // ---------- rato ----------

  _casotaPx() {
    const c = this.casota;
    return { L: c.x * this.W, T: c.y * this.H, R: (c.x + c.w) * this.W, B: (c.y + c.h) * this.H };
  }

  _handlePoints() {
    const { L, T, R, B } = this._casotaPx();
    return { tl: [L, T], tr: [R, T], br: [R, B], bl: [L, B] };
  }

  _down(e) {
    if (!this.active) return;
    const sx = e.clientX, sy = e.clientY;
    let hit = null;

    // 0) pontos da máscara / aberturas (no modo respetivo)
    if (this.mode !== 'casota') {
      const pts = this._editPoints();
      for (let k = 0; k < pts.length; k++) {
        const [x, y] = this._uToPx(pts[k].list[pts[k].i]);
        const [hx, hy] = this.toScreen(x, y);
        if (Math.hypot(sx - hx, sy - hy) < HANDLE_HIT) {
          this.pt = k;
          this.drag = { kind: 'ponto', k };
          this.overlay.setPointerCapture(e.pointerId);
          this._updateHelp();
          return;
        }
      }
    }

    // 1) cantos da projeção (no ecrã)
    for (let i = 0; i < 4; i++) {
      const cx = this.corners[i][0] * this.vw, cy = this.corners[i][1] * this.vh;
      if (Math.hypot(sx - cx, sy - cy) < CORNER_HIT) {
        hit = { kind: 'canto', i };
        break;
      }
    }
    // 2) pegas da casota (comparadas no ecrã, depois da perspetiva)
    if (!hit) {
      for (const [h, [x, y]] of Object.entries(this._handlePoints())) {
        const [hx, hy] = this.toScreen(x, y);
        if (Math.hypot(sx - hx, sy - hy) < HANDLE_HIT) {
          hit = { kind: 'casota', h };
          break;
        }
      }
    }
    // 3) interior da casota → mover
    const [px, py] = this.toScene(sx, sy);
    if (!hit) {
      const { L, T, R, B } = this._casotaPx();
      if (px >= L && px <= R && py >= T && py <= B) {
        hit = { kind: 'casota', h: 'mover', start: [px, py], orig: { ...this.casota } };
      }
    }
    if (!hit) return;

    this.drag = hit;
    this.sel = SELECTABLE.findIndex((s) => s.kind === hit.kind && (hit.kind === 'canto' ? s.i === hit.i : s.h === hit.h));
    this.overlay.setPointerCapture(e.pointerId);
    this._updateHelp();
    this.drawOverlay();
  }

  _move(e) {
    if (!this.active || !this.drag) return;
    const d = this.drag;
    if (d.kind === 'ponto') {
      const p = this._editPoints()[d.k];
      if (!p) return;
      const [px, py] = this.toScene(e.clientX, e.clientY);
      p.list[p.i] = this._pxToU(px, py);
      this._pointsChanged();
      return;
    }
    if (d.kind === 'canto') {
      this._setCorner(d.i, [e.clientX / this.vw, e.clientY / this.vh]);
      return;
    }
    const [px, py] = this.toScene(e.clientX, e.clientY);
    if (d.h === 'mover') {
      this.casota.x = d.orig.x + (px - d.start[0]) / this.W;
      this.casota.y = d.orig.y + (py - d.start[1]) / this.H;
      this._casotaChanged();
    } else {
      this._setEdges(d.h, px, py);
    }
  }

  _up(e) {
    if (this.drag && this.overlay.hasPointerCapture(e.pointerId)) this.overlay.releasePointerCapture(e.pointerId);
    this.drag = null;
  }

  // ---------- alterações ----------

  _setCorner(i, p) {
    const next = this.corners.map((c) => c.slice());
    next[i] = p;
    const q = next.map(([x, y]) => [x * this.vw, y * this.vh]);
    if (!isConvex(q)) return; // não deixar "dobrar" a imagem
    this.corners = next;
    this.dirty = true;
    this.applyTransform();
    this._updateHelp();
  }

  // Move as arestas da casota correspondentes à pega h para (px, py).
  _setEdges(h, px, py) {
    let { L, T, R, B } = this._casotaPx();
    const minW = MIN_SIZE * this.W, minH = MIN_SIZE * this.H;
    if (h.includes('l')) L = Math.min(px, R - minW);
    if (h.includes('r')) R = Math.max(px, L + minW);
    if (h.includes('t')) T = Math.min(py, B - minH);
    if (h.includes('b')) B = Math.max(py, T + minH);
    this.casota = { x: L / this.W, y: T / this.H, w: (R - L) / this.W, h: (B - T) / this.H };
    this._casotaChanged();
  }

  _casotaChanged() {
    this.dirty = true;
    this._emit();
    this._updateHelp();
  }

  _nudge(dx, dy) {
    if (this.mode !== 'casota') {
      const e = this._editPoints()[this.pt];
      if (!e) return;
      const [x, y] = this._uToPx(e.list[e.i]);
      e.list[e.i] = this._pxToU(x + dx, y + dy);
      this._pointsChanged();
      return;
    }
    const s = SELECTABLE[this.sel];
    if (s.kind === 'canto') {
      const [x, y] = this.corners[s.i];
      this._setCorner(s.i, [x + dx / this.vw, y + dy / this.vh]);
    } else if (s.h === 'mover') {
      this.casota.x += dx / this.W;
      this.casota.y += dy / this.H;
      this._casotaChanged();
    } else {
      const pts = this._handlePoints();
      const [x, y] = pts[s.h];
      this._setEdges(s.h, x + dx, y + dy);
    }
  }

  // ---------- teclado (devolve true se a tecla foi usada) ----------

  handleKey(e) {
    if (!this.active) return false;
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'm' || e.key === 'M') {
      this.mode = this.mode === 'casota' ? 'mascara' : this.mode === 'mascara' ? 'aberturas' : 'casota';
      this.pt = 0;
      this.toast(`A editar: ${{ casota: 'casota e cantos', mascara: 'máscara da casota', aberturas: 'aberturas (luz)' }[this.mode]}`);
      this._updateHelp();
      return true;
    }
    if (this.mode !== 'casota') {
      const pts = this._editPoints();
      const cur = pts[this.pt];
      switch (e.key) {
        case 'Tab':
          if (pts.length) this.pt = (this.pt + (e.shiftKey ? pts.length - 1 : 1)) % pts.length;
          this._updateHelp();
          return true;
        case 'a': case 'A':
          if (cur) {
            const nx = cur.list[(cur.i + 1) % cur.list.length];
            const p0 = cur.list[cur.i];
            cur.list.splice(cur.i + 1, 0, [r4((p0[0] + nx[0]) / 2), r4((p0[1] + nx[1]) / 2)]);
            this.pt++;
            this._pointsChanged();
          }
          return true;
        case 'Delete': case 'Backspace':
          if (cur) {
            if (cur.list.length > 3) cur.list.splice(cur.i, 1);
            else if (this.mode === 'aberturas') this.openings.splice(cur.oi, 1);
            this.pt = Math.max(0, this.pt - 1);
            this._pointsChanged();
          }
          return true;
        case 'n': case 'N':
          if (this.mode === 'aberturas') {
            this.openings.push({ id: `abertura${this.openings.length + 1}`, pontos: [[0.42, 0.42], [0.58, 0.42], [0.58, 0.58], [0.42, 0.58]] });
            this.pt = this._editPoints().length - 4;
            this._pointsChanged();
          }
          return true;
      }
    }
    switch (e.key) {
      case 'Tab':
        this.sel = (this.sel + (e.shiftKey ? SELECTABLE.length - 1 : 1)) % SELECTABLE.length;
        this._updateHelp();
        this.drawOverlay();
        return true;
      case 'ArrowLeft': this._nudge(-step, 0); return true;
      case 'ArrowRight': this._nudge(step, 0); return true;
      case 'ArrowUp': this._nudge(0, -step); return true;
      case 'ArrowDown': this._nudge(0, step); return true;
      case 's': case 'S':
        this.save();
        return true;
      case 'r': case 'R':
        if (e.shiftKey) {
          this._load(structuredClone(DEFAULT_CALIBRATION));
          this.toast('Calibração reposta de fábrica (ainda não gravada).');
          this.dirty = true;
        } else {
          this._load(this.saved);
          this.toast('Reposta a última calibração gravada.');
          this.dirty = false;
        }
        this.applyTransform();
        this._updateHelp();
        return true;
      case 'h': case 'H':
        this.showHelp = !this.showHelp;
        this._updateHelp();
        return true;
      case 'Escape':
        this.exit();
        return true;
    }
    return false;
  }

  // ---------- gravar ----------

  toJSON() {
    return {
      _nota: 'Gerado pelo modo de calibração (tecla C, depois S para gravar). Pode ser editado à mão.',
      cantos: this.corners.map(([x, y]) => [r4(x), r4(y)]),
      _cantos: 'Cantos da imagem no ecrã (superior esq., superior dir., inferior dir., inferior esq.), em frações da janela.',
      casota: { x: r4(this.casota.x), y: r4(this.casota.y), w: r4(this.casota.w), h: r4(this.casota.h) },
      _casota: 'Retângulo da casota em frações da imagem (x, y = canto superior esquerdo; w, h = largura e altura).',
      mascara: this.mask.map(([x, y]) => [r4(x), r4(y)]),
      _mascara: 'Contorno real da casota (polígono), em unidades da casota (0..1). Esconde as figuras que passam por trás; o ponto mais alto é onde acaba o feixe da estrela.',
      aberturas: this.openings.map((o) => ({ id: o.id, pontos: o.pontos.map(([x, y]) => [r4(x), r4(y)]) })),
      _aberturas: 'Porta/janelas da casota (polígonos, unidades da casota): por aqui sai a luz da manjedoura para a parede.',
    };
  }

  async save() {
    const data = this.toJSON();
    try {
      const res = await fetch('/api/calibration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) throw new Error(j.erro || `HTTP ${res.status}`);
      this.saved = sanitize(data);
      this.dirty = false;
      this.toast(`Calibração gravada em ${j.ficheiro || 'config/calibration.json'}`);
    } catch (err) {
      this._download(data);
      this.toast(`Não foi possível gravar: ${err.message}. Foi descarregado calibration.json — copie-o para config/.`, 9000);
    }
    this._updateHelp();
  }

  _download(data) {
    const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'calibration.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // ---------- desenho ----------

  _updateHelp() {
    const el = this.help;
    if (!this.active || !this.showHelp) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    const s = SELECTABLE[this.sel];
    const modeLine = {
      casota: 'A editar: CASOTA e cantos (M: máscara)',
      mascara: 'A editar: MÁSCARA (M: aberturas) · A: +ponto · Delete: −ponto',
      aberturas: 'A editar: ABERTURAS (M: casota) · N: nova · A: +ponto · Delete: −ponto',
    }[this.mode];
    const selLine = this.mode === 'casota' ? s.label : `ponto ${this.pt + 1} de ${this._editPoints().length}`;
    el.textContent =
      'CALIBRAÇÃO\n' +
      'Círculos: cantos da projeção · Retângulo amarelo: casota\n' +
      'Ciano: máscara · Laranja: aberturas\n' +
      modeLine + '\n' +
      'Tab: selecionar · Setas: afinar (Shift ×10)\n' +
      'S: gravar · R: repor gravada · Shift+R: repor de fábrica\n' +
      'H: esconder ajuda · C ou Esc: sair\n\n' +
      `Selecionado: ${selLine}\n` +
      (this.dirty ? '● Alterações por gravar' : '✓ Gravado');
  }

  drawOverlay() {
    const g = this.octx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.overlay.width, this.overlay.height);
    if (!this.active) return;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const pts = this.corners.map(([x, y]) => [x * this.vw, y * this.vh]);
    g.lineWidth = 3;
    g.strokeStyle = '#00e5ff';
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();

    const selCorner = SELECTABLE[this.sel].kind === 'canto' ? SELECTABLE[this.sel].i : -1;
    g.font = 'bold 18px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    pts.forEach(([x, y], i) => {
      const sel = i === selCorner;
      g.beginPath();
      g.arc(x, y, sel ? 22 : 18, 0, Math.PI * 2);
      g.fillStyle = sel ? 'rgba(255,40,40,0.85)' : 'rgba(0,229,255,0.75)';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#ffffff';
      g.stroke();
      g.fillStyle = '#000000';
      g.fillText(String(i + 1), x, y);
    });
  }

  // Grelha de teste e contorno da casota, desenhados na própria cena (por
  // isso aparecem com a perspetiva já corrigida).
  drawScene(ctx, layout) {
    if (!this.active) return;
    const { W, H } = this;
    const lw = Math.max(1, H / 720);
    ctx.save();

    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let i = 1; i < 16; i++) {
      const x = Math.round((i * W) / 16) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let j = 1; j < 9; j++) {
      const y = Math.round((j * H) / 9) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // limites da imagem e centro
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6 * lw;
    ctx.strokeRect(3 * lw, 3 * lw, W - 6 * lw, H - 6 * lw);
    ctx.lineWidth = 2 * lw;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 30 * lw, H / 2);
    ctx.lineTo(W / 2 + 30 * lw, H / 2);
    ctx.moveTo(W / 2, H / 2 - 30 * lw);
    ctx.lineTo(W / 2, H / 2 + 30 * lw);
    ctx.stroke();

    // horizonte
    ctx.strokeStyle = 'rgba(0,229,255,0.8)';
    ctx.setLineDash([12 * lw, 10 * lw]);
    ctx.beginPath();
    ctx.moveTo(0, layout.horizonY);
    ctx.lineTo(W, layout.horizonY);
    ctx.stroke();
    ctx.setLineDash([]);

    // casota
    const { L, T, R, B } = this._casotaPx();
    const s = SELECTABLE[this.sel];
    const moving = s.kind === 'casota' && s.h === 'mover';
    ctx.fillStyle = 'rgba(255,200,0,0.14)';
    ctx.fillRect(L, T, R - L, B - T);
    ctx.lineWidth = (moving ? 6 : 4) * lw;
    ctx.strokeStyle = moving ? '#ff3030' : '#ffc800';
    ctx.strokeRect(L, T, R - L, B - T);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(L, T);
    ctx.lineTo(R, B);
    ctx.moveTo(R, T);
    ctx.lineTo(L, B);
    ctx.stroke();

    const hs = 9 * lw;
    for (const [h, [x, y]] of Object.entries(this._handlePoints())) {
      const sel = s.kind === 'casota' && s.h === h;
      ctx.fillStyle = sel ? '#ff3030' : '#ffc800';
      ctx.fillRect(x - hs, y - hs, hs * 2, hs * 2);
    }

    ctx.fillStyle = '#ffc800';
    ctx.font = `bold ${Math.round(H / 26)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('CASOTA', (L + R) / 2, T + 8 * lw);

    this.drawMask(ctx, lw, true);
    ctx.restore();
  }

  // Máscara (ciano) e aberturas (laranja) com as pegas. Também usado pela
  // vista de composição (K), sem pegas.
  drawMask(ctx, lw = 1, handles = false) {
    const sel = handles && this.mode !== 'casota' ? this._editPoints()[this.pt] : null;
    const poly = (list, color, closed) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3 * lw;
      ctx.beginPath();
      list.forEach((p, i) => {
        const [x, y] = this._uToPx(p);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      if (closed) ctx.closePath();
      ctx.stroke();
    };
    poly(this.mask, '#00e5ff', true);
    for (const o of this.openings) poly(o.pontos, '#ffb347', true);
    if (!handles) return;
    const hs = 8 * lw;
    const dot = (list, color, editing) => {
      list.forEach((p, i) => {
        const [x, y] = this._uToPx(p);
        const isSel = sel && sel.list === list && sel.i === i;
        ctx.fillStyle = isSel ? '#ff3030' : color;
        ctx.globalAlpha = editing ? 1 : 0.45;
        ctx.beginPath();
        ctx.arc(x, y, isSel ? hs * 1.3 : hs, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    };
    dot(this.mask, '#00e5ff', this.mode === 'mascara');
    for (const o of this.openings) dot(o.pontos, '#ffb347', this.mode === 'aberturas');
  }
}
