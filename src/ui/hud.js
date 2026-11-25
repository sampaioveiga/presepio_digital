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
