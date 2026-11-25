// Vista de composição (tecla K): retângulos e etiquetas por cima da cena com
// o que já existe (casota, colinas, percursos dos pastores e dos Reis, anjo,
// lua, estrela, coruja) e a proposta da aldeia (config/aldeia.json).
// Desenhada na própria cena (segue a calibração). Só para afinar.

const COLORS = {
  livre: '#ff5050',
  fundo: '#6fa8ff',
  meio: '#7be08a',
  frente: '#ffb347',
  existe: '#ffffff',
  narrativa: '#ffd24a',
  percurso: '#ff8cf0',
};

export class CompositionView {
  constructor(cfg) {
    this.cfg = cfg || {};
    this.visible = false;
  }

  toggle() {
    this.visible = !this.visible;
  }

  draw(ctx, layout, scene, ceu, hills) {
    if (!this.visible) return;
    const L = layout;
    const X = (u) => L.px(u);
    const Y = (v) => L.py(v);
    const fs = Math.round(L.H / 52);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 2;
    ctx.font = `${fs}px sans-serif`;
    ctx.textBaseline = 'top';

    const label = (text, x, y, color) => {
      const w = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(x - 2, y - 1, w + 4, fs + 3);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };
    const rect = (x, y, w, h, color, text, dashed) => {
      ctx.strokeStyle = color;
      ctx.setLineDash(dashed ? [8, 6] : []);
      ctx.strokeRect(X(x), Y(y), X(x + w) - X(x), Y(y + h) - Y(y));
      ctx.setLineDash([]);
      if (text) label(text, X(x) + 3, Y(y) + 3, color);
    };
    const path = (pts, color, text) => {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [x, y] of pts) {
        ctx.beginPath();
        ctx.arc(X(x), Y(y), 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // seta no último troço
      if (pts.length > 1) {
        const [x0, y0] = pts[pts.length - 2], [x1, y1] = pts[pts.length - 1];
        const a = Math.atan2(Y(y1) - Y(y0), X(x1) - X(x0));
        ctx.beginPath();
        ctx.moveTo(X(x1), Y(y1));
        ctx.lineTo(X(x1) - 12 * Math.cos(a - 0.4), Y(y1) - 12 * Math.sin(a - 0.4));
        ctx.lineTo(X(x1) - 12 * Math.cos(a + 0.4), Y(y1) - 12 * Math.sin(a + 0.4));
        ctx.closePath();
        ctx.fill();
      }
      if (text) label(text, X(pts[0][0]) + 6, Y(pts[0][1]) + 6, color);
    };

    // ---- o que já existe ----
    ctx.strokeStyle = COLORS.existe;
    ctx.lineWidth = 3;
    ctx.strokeRect(L.cx, L.cy, L.cw, L.ch);
    ctx.lineWidth = 2;
    label('CASOTA (calibração)', L.cx + 4, L.cy + L.ch - fs - 6, COLORS.existe);

    // Colinas (linha real).
    if (hills && hills.ys && hills.ys.length) {
      ctx.strokeStyle = COLORS.existe;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      for (let i = 0; i < hills.ys.length; i++) {
        const x = Math.min(i * 4, hills.x1);
        if (i) ctx.lineTo(x, hills.ys[i]);
        else ctx.moveTo(x, hills.ys[i]);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      label('colinas (já existem)', 6, L.horizonY - L.ch * 0.3, COLORS.existe);
    }

    // Pastores: dormem nas colinas → descem → fogueira.
    const P = scene.pastores || {};
    const hx = Number(P.colinas?.x ?? -0.78);
    const fire = scene.fogueira || {};
    path([[hx, 0.82], [(hx + Number(fire.x ?? -0.52)) / 2, 0.93], [Number(fire.x ?? -0.52), 1.0]], COLORS.narrativa, 'pastores: colinas → fogueira');
    for (const m of P.membros || []) {
      ctx.fillStyle = COLORS.narrativa;
      ctx.beginPath();
      ctx.arc(X(m.x), Y(m.y), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    rect(Number(fire.x ?? -0.52) - 0.06, 0.88, 0.12, 0.12, COLORS.narrativa, 'fogueira');

    // Reis: ao longe → camelos → ajoelhar.
    const M = scene.magos || {};
    const far = M.longe || {};
    const fy = 1 - Number(far.elevacao ?? 0.12);
    const kneel = (M.ajoelhar || []).map((k) => [Number(k.x), Number(k.y ?? 1)]);
    path([[Number(far.x ?? 1.72), fy], [1.6, 0.96], ...(kneel.length ? [kneel[kneel.length - 1], kneel[0]] : [])], COLORS.narrativa, 'Reis: ao longe → casota');
    rect(1.25, 0.86, 0.75, 0.14, COLORS.narrativa, 'camelos e Reis (adoração)');

    // Anjo + coro.
    const A = scene.anjo || {};
    const ah = Number(A.altura ?? 0.48);
    rect(Number(A.x) - ah * 0.45 * (L.ch / L.cw), Number(A.y) - ah, ah * 0.9 * (L.ch / L.cw), ah, COLORS.narrativa, 'anjo');
    for (const c of A.coro || []) {
      const h = ah * Number(c.escala ?? 0.6);
      const cx = Number(A.x) + Number(c.dx) * ah * (L.ch / L.cw);
      const cy = Number(A.y) + Number(c.dy) * ah;
      rect(cx - h * 0.45 * (L.ch / L.cw), cy - h, h * 0.9 * (L.ch / L.cw), h, COLORS.narrativa, 'coro');
    }

    // Estrela e feixe até ao telhado.
    const S = scene.estrelaBelem || {};
    ctx.strokeStyle = COLORS.existe;
    ctx.beginPath();
    ctx.arc(X(S.x ?? 0.5), Y(S.y ?? -0.6), L.size(S.tamanho ?? 0.09) * 2.2, 0, Math.PI * 2);
    ctx.moveTo(X(S.x ?? 0.5), Y(S.y ?? -0.6));
    ctx.lineTo(X(0.5), L.cy);
    ctx.stroke();
    label('Estrela + feixe', X(S.x ?? 0.5) + 30, Y(S.y ?? -0.6), COLORS.existe);

    // Lua (arco).
    const lua = (ceu && ceu.lua) || {};
    const arc = lua.arco || {};
    ctx.strokeStyle = COLORS.existe;
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) {
      const u = i / 30;
      const x = ((arc.xInicio ?? 0.96) + ((arc.xFim ?? 0.04) - (arc.xInicio ?? 0.96)) * u) * L.W;
      const y = ((arc.yBaixo ?? 0.4) + ((arc.yAlto ?? 0.07) - (arc.yBaixo ?? 0.4)) * Math.sin(Math.PI * u)) * L.H;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    label('lua', L.W * 0.9, L.H * (arc.yBaixo ?? 0.4) - fs * 2, COLORS.existe);

    // Coruja.
    const O = scene.coruja || {};
    rect(Number(O.x ?? 0.82) - 0.05, Number(O.y ?? 0.02) - 0.13, 0.1, 0.13, COLORS.existe, 'coruja');

    // ---- proposta da aldeia ----
    for (const z of this.cfg.zonas || []) rect(z.x, z.y, z.w, z.h, COLORS[z.plano] || '#ccc', z.rotulo, z.plano === 'livre');
    for (const p of Object.values(this.cfg.percursos || {})) path(p.pontos, COLORS.percurso, p.rotulo);
    // Máscara e aberturas de exemplo.
    const cas = this.cfg.casota || {};
    if (cas.mascaraExemplo) {
      ctx.strokeStyle = '#00e5ff';
      ctx.setLineDash([10, 4]);
      ctx.beginPath();
      cas.mascaraExemplo.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      ctx.stroke();
      ctx.setLineDash([]);
      label('máscara (exemplo; afina-se na calibração)', L.cx + 4, L.cy + 4, '#00e5ff');
    }
    for (const a of cas.aberturasExemplo || []) {
      ctx.strokeStyle = '#ffcf7a';
      ctx.beginPath();
      a.pontos.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      ctx.closePath();
      ctx.stroke();
      label(`abertura: ${a.id} (luz derrama)`, X(a.pontos[1][0]), Y(a.pontos[1][1]) - fs - 4, '#ffcf7a');
    }

    // Legenda.
    const leg = [
      ['casota / já existe', COLORS.existe],
      ['narrativa (Fase 3)', COLORS.narrativa],
      ['aldeia: plano de fundo', COLORS.fundo],
      ['aldeia: plano do meio', COLORS.meio],
      ['percursos das figuras da aldeia', COLORS.percurso],
      ['zona livre', COLORS.livre],
    ];
    leg.forEach(([t, c], i) => label(t, L.W - 250, 10 + i * (fs + 6), c));
    ctx.restore();
  }
}
