import { mixColor } from '../core/math.js';

// Figuras vetoriais desenhadas por partes.
//
// Cada figura é definida em "unidades de figura": origem (0, 0) nos pés, ao
// centro; y negativo para cima. `height` é a altura nominal (para escalar).
// Cada parte tem:
//   id     nome da parte (para animar: cabeça, braço, pata…)
//   d      path SVG (o mesmo formato do atributo `d` de <path>)
//   role   papel de cor; a cor vem do tema (figuras.cores[role])
//   pivot  [x, y] ponto à volta do qual a parte roda (opcional)
//   evenodd  true para formas com buraco (ex.: auréola em anel)
//   halo   true para partes que só aparecem se o tema tiver auréolas
//   group  (opcional) id do grupo cuja pose a parte segue (ex.: o chifre
//          segue a 'cabeca'); por omissão, a pose usada é a do próprio id
//   parent (opcional) pose aplicada antes da própria (ex.: orelhas que
//          mexem sozinhas mas acompanham a cabeça)
//
// Os paths SVG são convertidos uma única vez em Path2D, que o canvas desenha
// muito depressa.

// Círculo completo como path SVG.
export const circle = (cx, cy, r) =>
  `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;

export const ellipse = (cx, cy, rx, ry) =>
  `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;

// Anel (para auréolas): dois círculos com regra evenodd.
export const ring = (cx, cy, r, thickness) => `${circle(cx, cy, r)} ${circle(cx, cy, r - thickness)}`;

export function buildFigure(def) {
  const pivotOf = (id) => (def.parts.find((q) => q.id === id) || {}).pivot || [0, 0];
  return {
    name: def.name,
    height: def.height,
    luz: def.luz || null,
    luzGrupo: def.luzGrupo || null,
    luzPivo: def.luzPivo || [0, 0],
    flauta: def.flauta || null,
    sela: def.sela || null,
    presente: def.presente || null,
    // Parte pelo id (ex.: o presente, para o desenhar pousado no chão).
    part(id) {
      const p = this.parts.find((q) => q.id === id);
      return p ? p : null;
    },
    parts: def.parts.map((p) => ({
      id: p.id,
      key: p.group || p.id,
      parent: p.parent || null,
      parentPivot: p.parent ? pivotOf(p.parent) : null,
      role: p.role,
      pivot: p.group ? pivotOf(p.group) : p.pivot || [0, 0],
      evenodd: !!p.evenodd,
      halo: !!p.halo,
      path: new Path2D(p.d),
    })),
  };
}

// Prepara as cores de um tema para desenhar figuras (feito ao mudar de tema,
// nunca em cada frame).
// `fog` (opcional): { cor, k, brilho } para figuras ao longe (perspetiva
// atmosférica): as cores tendem para `cor` com mistura `k` e escurecem.
export function figureStyle(themeFig, scaleColor, fog = null) {
  const k = Number(themeFig.brilho ?? 1);
  const colors = {};
  const tone = (hex) => (fog ? mixColor(hex, fog.cor, fog.k, k * fog.brilho) : scaleColor(hex, k));
  for (const [role, hex] of Object.entries(themeFig.cores || {})) {
    if (!role.startsWith('_')) colors[role] = tone(hex);
  }
  // Papéis sem cor no tema usam "padrao" (ou magenta, para se notar).
  const fallback = colors.padrao || '#ff00ff';
  const outline = themeFig.contorno || {};
  return {
    colors,
    halos: themeFig.aureolas !== false,
    outlineColor: outline.cor || '#000000',
    outlineWidth: Number(outline.largura) || 0,
    fallback,
  };
}

// Desenha a figura com os pés em (x, y) e altura `heightPx`.
// `pose` (opcional): { idDaParte: { rot, dx, dy } } em radianos/unidades.
// `pose._corpo` (opcional): { rot, dx, dy, sy } aplicado à figura inteira, à
// volta dos pés (balanço do andar, respiração, mudança de peso).
export function drawFigure(ctx, fig, style, x, y, heightPx, flip = false, pose = null) {
  const s = heightPx / fig.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -s : s, s);
  const root = pose && pose._corpo;
  if (root) {
    ctx.translate(root.dx || 0, root.dy || 0);
    if (root.rot) ctx.rotate(root.rot);
    if (root.sy && root.sy !== 1) ctx.scale(1, root.sy);
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = style.outlineWidth;
  ctx.strokeStyle = style.outlineColor;

  for (const part of fig.parts) {
    if (part.halo && !style.halos) continue;
    const pp = pose && part.parent && pose[part.parent];
    const p = pose && pose[part.key];
    if (pp || p) ctx.save();
    if (pp) applyPose(ctx, pp, part.parentPivot);
    if (p) applyPose(ctx, p, part.pivot);
    const rule = part.evenodd ? 'evenodd' : 'nonzero';
    if (style.outlineWidth > 0 && !part.halo) ctx.stroke(part.path);
    ctx.fillStyle = style.colors[part.role] || style.fallback;
    ctx.fill(part.path, rule);
    if (pp || p) ctx.restore();
  }
  ctx.restore();
}

function applyPose(ctx, p, pivot) {
  const px = pivot[0], py = pivot[1];
  ctx.translate(px + (p.dx || 0), py + (p.dy || 0));
  if (p.rot) ctx.rotate(p.rot);
  if (p.sy !== undefined && p.sy !== 1) ctx.scale(1, p.sy);
  ctx.translate(-px, -py);
}

// Posição no ecrã de um ponto da figura (ex.: a luz da lanterna), ignorando
// as poses. Escreve em `out` (sem alocar).
export function figurePoint(fig, pt, x, y, heightPx, flip, out) {
  const s = heightPx / fig.height;
  out[0] = x + pt[0] * s * (flip ? -1 : 1);
  out[1] = y + pt[1] * s;
  return out;
}

// Buffer fora do ecrã para desenhar uma figura com transparência sem se
// verem as sobreposições das partes. Só é refeito quando o tamanho muda.
export class FadeBuffer {
  constructor() {
    this.canvas = null;
    this.ctx = null;
  }

  // Desenha a figura com opacidade `alpha`. (w, h) = caixa em píxeis à volta
  // dos pés (largura total, altura total); a figura fica centrada em x.
  draw(ctx, fig, style, x, y, heightPx, flip, pose, alpha, boxW, boxH) {
    if (alpha >= 0.999) {
      drawFigure(ctx, fig, style, x, y, heightPx, flip, pose);
      return;
    }
    if (alpha <= 0.001) return;
    const w = Math.ceil(boxW), h = Math.ceil(boxH);
    if (!this.canvas || this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = Math.max(1, w);
      this.canvas.height = Math.max(1, h);
      this.ctx = this.canvas.getContext('2d');
    }
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    const bottomPad = Math.round(h * 0.04);
    drawFigure(g, fig, style, w / 2, h - bottomPad, heightPx, flip, pose);
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.canvas, Math.round(x - w / 2), Math.round(y - h + bottomPad));
    ctx.globalAlpha = prev;
  }
}
