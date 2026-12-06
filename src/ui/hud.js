// Elementos de interface em HTML (fora do canvas, sem perspetiva):
// mensagens temporárias, ecrã de erro, overlay de debug e caixa "saltar para".

export class Toast {
  constructor(el) {
    this.el = el;
    this.timer = 0;
  }

  show(text, ms = 2500) {
    this.el.textContent = text;
    this.el.hidden = false;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => (this.el.hidden = true), ms);
  }
}

export function showError(el, message) {
  el.textContent = 'Erro ao arrancar o presépio:\n\n' + message + '\n\nCorrija o ficheiro e carregue em F5.';
  el.hidden = false;
}

const fmtTime = (sec) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

// Overlay de debug: atualiza o texto 4× por segundo (não em todos os frames).
export class DebugOverlay {
  constructor(el, visible) {
    this.el = el;
    this.visible = visible;
    this.el.hidden = !visible;
    this.frames = 0;
    this.lastUpdate = 0;
    this.fps = 0;
  }

  toggle() {
    this.visible = !this.visible;
    this.el.hidden = !this.visible;
  }

  frame(now, info) {
    this.frames++;
    const dt = now - this.lastUpdate;
    if (dt < 250) return;
    this.fps = (this.frames * 1000) / dt;
    this.frames = 0;
    this.lastUpdate = now;
    if (!this.visible) return;

    const lines = [
      `${fmtTime(info.t)}  ·  ${info.phase || '—'}`,
      `${this.fps.toFixed(0)} fps  ·  tema ${info.theme}  ·  ×${info.speed}`,
      '',
    ];
    for (const [name, v] of info.tracks) lines.push(`${name.padEnd(14)} ${v.toFixed(2)}`);
    if (info.vida) lines.push('', `vida: ${info.vida}`);
    if (info.bench) lines.push(`medição: ${info.bench}`);
    if (info.cenas && info.cenas.length) lines.push('', ...info.cenas.map((c) => `cena: ${c}`));
    if (info.olhar) lines.push('', `olhar: ${info.olhar}`);
    if (info.events) {
      const ev = info.events;
      const active = ev.activeList(info.t);
      lines.push('', `eventos agora: ${active.length ? active.join(', ') : '—'}`);
      const since = ev.sinceLast(info.t);
      lines.push(`desde o último: ${since > 0 ? since.toFixed(0) + ' s' : 'a acontecer'}`);
      const up = ev.upcoming(info.t, 3);
      lines.push(`próximos: ${up.length ? up.map((e) => `${fmtTime(e.start)} ${e.name}`).join(' · ') : '—'}`);
    }
    this.el.textContent = lines.join('\n');
  }
}

// Caixa para saltar para um minuto (G). Aceita "12", "12.5" ou "12:30".
export class JumpBox {
  constructor(el, onJump) {
    this.el = el;
    this.input = el.querySelector('input');
    this.onJump = onJump;
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const v = this._parse(this.input.value);
        this.close();
        if (v !== null) this.onJump(v);
      } else if (e.key === 'Escape') {
        this.close();
      }
    });
    this.input.addEventListener('blur', () => this.close());
  }

  get open() {
    return !this.el.hidden;
  }

  show() {
    this.el.hidden = false;
    this.input.value = '';
    this.input.focus();
  }

  close() {
    this.el.hidden = true;
    this.input.blur();
  }

  _parse(text) {
    const t = text.trim().replace(',', '.');
    let m = /^(\d+):(\d{1,2})$/.exec(t);
    if (m) return Number(m[1]) + Number(m[2]) / 60;
    m = /^\d+(\.\d+)?$/.exec(t);
    return m ? Number(t) : null;
  }
}

// Medição de desempenho (tecla B): 10 s de frames, sem alocar durante a
// medição. Mede o FPS real e o tempo de CPU gasto a desenhar cada frame
// (o trabalho da GPU é assíncrono e só aparece no FPS).
export class Benchmark {
  constructor(onDone, seconds = 10) {
    this.onDone = onDone;
    this.ms = seconds * 1000;
    this.costs = new Float32Array(4096);
    this.n = 0;
    this.running = false;
    this.startAt = 0;
    this.label = '';
    this.last = '';
  }

  start(label) {
    this.label = label;
    this.n = 0;
    this.startAt = -1;
    this.running = true;
  }

  frame(now, costMs) {
    if (!this.running) return;
    if (this.startAt < 0) this.startAt = now;
    if (this.n < this.costs.length) this.costs[this.n++] = costMs;
    const el = now - this.startAt;
    if (el < this.ms) return;
    this.running = false;
    const n = this.n;
    const sorted = Array.from(this.costs.subarray(0, n)).sort((a, b) => a - b);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += sorted[i];
    const fps = (n * 1000) / el;
    const avg = sum / Math.max(1, n);
    const p95 = sorted[Math.min(n - 1, Math.floor(n * 0.95))] || 0;
    this.last = `${this.label}: ${fps.toFixed(1)} fps, desenho ${avg.toFixed(1)} ms (p95 ${p95.toFixed(1)} ms)`;
    console.log('[medição]', this.last);
    this.onDone(`Medição — ${this.last}`);
  }
}

// Vista do ciclo inteiro (tecla L): momentos guiados como blocos, eventos
// aleatórios como marcas (altura = peso), silêncios > 60 s a vermelho e o
// instante atual. A barra só é redesenhada quando a agenda muda; o cursor
// 4× por segundo.
export class AgendaView {
  constructor(el, cycleSeconds) {
    this.el = el;
    this.canvas = el.querySelector('canvas');
    this.pre = el.querySelector('pre');
    this.g = this.canvas.getContext('2d');
    this.cycle = cycleSeconds;
    this.visible = false;
    this._ver = -1;
    this._last = 0;
    this.base = null;
  }

  toggle() {
    this.visible = !this.visible;
    this.el.hidden = !this.visible;
    this._ver = -1;
  }

  _build(events, narrative) {
    const W = this.canvas.width, H = this.canvas.height;
    const C = this.cycle;
    const x = (s) => 10 + ((W - 20) * s) / C;
    const b = document.createElement('canvas');
    b.width = W;
    b.height = H;
    const g = b.getContext('2d');
    g.fillStyle = '#111';
    g.fillRect(0, 0, W, H);
    // Minutos.
    g.fillStyle = '#888';
    g.font = '11px monospace';
    for (let m = 0; m <= C / 60; m++) {
      g.fillRect(x(m * 60), 100, 1, 6);
      g.fillText(String(m), x(m * 60) - 3, 118);
    }
    // Momentos guiados.
    const colors = ['#6b8cff', '#ffcf5a', '#7fd48a', '#ff9a5a', '#d48aff', '#5ad4d4'];
    narrative.moments.forEach((m, i) => {
      const c = colors[i % colors.length];
      g.fillStyle = c + '55';
      g.fillRect(x(m.start), 6, x(m.end) - x(m.start), 30);
      g.fillStyle = c;
      g.fillRect(x(m.actStart), 6, Math.max(1, x(m.actEnd) - x(m.actStart)), 4);
      g.fillText(m.name.slice(0, 18), x(m.start) + 3, 26);
    });
    // Eventos aleatórios (micro não aparecem).
    const spans = narrative.activitySpans();
    for (const e of events.list) {
      if (e.weight === 0) continue;
      spans.push([e.start, e.end]);
      g.fillStyle = e.forced ? '#ff7ad9' : e.weight === 2 ? '#ffd24a' : '#9fe0ff';
      const h = e.weight === 2 ? 40 : 26;
      g.fillRect(x(e.start), 92 - h, Math.max(2, x(e.end) - x(e.start)), h);
    }
    // Silêncios > 60 s (até ao fim do ciclo) a vermelho.
    spans.sort((p, q) => p[0] - q[0]);
    let cur = 0;
    g.fillStyle = '#ff3030';
    const gaps = [];
    for (const [a, bb] of spans) {
      if (a - cur > 60) {
        g.fillRect(x(cur), 94, x(a) - x(cur), 5);
        gaps.push([cur, a]);
      }
      cur = Math.max(cur, bb);
    }
    if (C - cur > 60) {
      g.fillRect(x(cur), 94, x(C) - x(cur), 5);
      gaps.push([cur, C]);
    }
    this.base = b;
    // Lista.
    const lines = [];
    for (const m of narrative.moments) lines.push(`${fmtTime(m.start)}–${fmtTime(m.end)}  ${m.name}`);
    lines.push('');
    for (const e of events.list) {
      if (e.weight === 0) continue;
      lines.push(`${fmtTime(e.start)}  ${e.name}${e.weight === 2 ? ' (médio)' : ''}${e.forced ? ' *' : ''}`);
    }
    lines.push('', `* forçado pela regra dos 30-60 s (${events.forced})`);
    lines.push(gaps.length ? `silêncios > 60 s: ${gaps.map(([a, bb]) => `${fmtTime(a)}–${fmtTime(bb)}`).join(', ')}` : 'sem silêncios > 60 s');
    this.pre.textContent = lines.join('\n');
    this._ver = events.version;
  }

  frame(now, t, events, narrative) {
    if (!this.visible) return;
    if (this._ver !== events.version || !this.base) this._build(events, narrative);
    if (now - this._last < 250) return;
    this._last = now;
    const g = this.g;
    g.drawImage(this.base, 0, 0);
    const X = 10 + ((this.canvas.width - 20) * t) / this.cycle;
    g.fillStyle = '#fff';
    g.fillRect(X - 1, 0, 2, 100);
  }
}
