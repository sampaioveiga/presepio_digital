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
      `${fmtTime(info.t)}  ·  ${info.phase}`,
      `${this.fps.toFixed(0)} fps  ·  tema ${info.theme}  ·  ×${info.speed}`,
      '',
    ];
    for (const [name, v] of info.tracks) lines.push(`${name.padEnd(14)} ${v.toFixed(2)}`);
    if (info.vida) lines.push('', `vida: ${info.vida}`);
    if (info.bench) lines.push(`medição: ${info.bench}`);
    if (info.events) {
      const active = info.events.activeList(info.t);
      lines.push('', `eventos: ${active.length ? active.join(', ') : '—'}`);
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
