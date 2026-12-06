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
//   parent (opcional) id da parte "pai": a pose do pai (e a do pai do pai…)
//          aplica-se antes da própria (ex.: orelhas que mexem sozinhas mas
//          acompanham a cabeça; antebraço que acompanha o braço, que por sua
//          vez acompanha o tronco)
//
// A figura pode ter `anchors`: pontos nomeados (mãos, colo…) que seguem a
// pose da parte a que pertencem: { nome: { x, y, key, parent } }. Servem para
// prender objetos (o Menino, presentes) e para saber para onde olhar.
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

// Membro afilado com pontas redondas, de (x0,y0) a (x1,y1), com largura w0
// no início e w1 no fim. Devolve um path SVG (para braços e pernas).
export function limb(x0, y0, x1, y1, w0, w1 = w0) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len; // normal
  const r0 = w0 / 2, r1 = w1 / 2;
  const f = (v) => +v.toFixed(2);
  return (
    `M ${f(x0 + nx * r0)} ${f(y0 + ny * r0)} L ${f(x1 + nx * r1)} ${f(y1 + ny * r1)} ` +
    `A ${r1} ${r1} 0 0 0 ${f(x1 - nx * r1)} ${f(y1 - ny * r1)} L ${f(x0 - nx * r0)} ${f(y0 - ny * r0)} ` +
    `A ${r0} ${r0} 0 0 0 ${f(x0 + nx * r0)} ${f(y0 + ny * r0)} Z`
  );
}

// Cadeia de ancestrais de uma parte, do mais afastado ao mais próximo:
// [{ key, pivot }, …]. Cada pai pode ter o seu próprio pai.
function chainOf(def, parentId) {
  const chain = [];
  let id = parentId;
  for (let guard = 0; id && guard < 8; guard++) {
    const p = def.parts.find((q) => q.id === id);
    if (!p) break;
    const pv = p.group ? (def.parts.find((q) => q.id === p.group) || {}).pivot : p.pivot;
    chain.unshift({ key: p.group || p.id, pivot: pv || [0, 0] });
    id = p.parent;
  }
  return chain;
}

// Âncoras: a parte que as move é `key` (grupo ou id) e, opcionalmente,
// `parent` (cadeia de pais, aplicada antes). Guarda também os pivôs.
function buildAnchors(def) {
  const out = {};
  const pivotOf = (id) => (def.parts.find((q) => q.id === id) || {}).pivot || [0, 0];
  for (const [name, a] of Object.entries(def.anchors || {})) {
    out[name] = {
      x: a.x,
      y: a.y,
      key: a.key || null,
      keyPivot: a.key ? pivotOf(a.key) : null,
      chain: chainOf(def, a.parent),
    };
  }
  return out;
}

export function buildFigure(def) {
  const pivotOf = (id) => (def.parts.find((q) => q.id === id) || {}).pivot || [0, 0];
  return {
    name: def.name,
    height: def.height,
    anchors: buildAnchors(def),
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
      chain: chainOf(def, p.parent),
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
// `pose` (opcional): { idDaParte: { rot, dx, dy, sy, sx, kx } } em radianos/
// unidades. `sx`/`sy` = escala (sx -1 espelha); `kx` = inclinação lateral
// (shear): x' = x + kx·y, que mantém os pés no chão e inclina o resto (kx < 0
// inclina para a direita do ecrã), para figuras ajoelhadas ou curvadas.
// `pose._corpo` (opcional): { rot, dx, dy, sy, kx } aplicado à figura inteira,
// à volta dos pés (balanço do andar, respiração, mudança de peso).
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
    if (root.sx !== undefined && root.sx !== 1) ctx.scale(root.sx, 1);
    if (root.kx) ctx.transform(1, 0, root.kx, 1, 0, 0);
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = style.outlineWidth;
  ctx.strokeStyle = style.outlineColor;

  for (const part of fig.parts) {
    if (part.halo && !style.halos) continue;
    // Poses neutras não gastam save/restore. Ancestrais: do mais afastado
    // ao mais próximo, e por fim a própria.
    let moved = false;
    if (pose) {
      const chain = part.chain;
      for (let i = 0; i < chain.length; i++) {
        const q = pose[chain[i].key];
        if (q && !isIdle(q)) {
          if (!moved) ctx.save();
          moved = true;
          applyPose(ctx, q, chain[i].pivot);
        }
      }
      const p = pose[part.key];
      if (p && !isIdle(p)) {
        if (!moved) ctx.save();
        moved = true;
        applyPose(ctx, p, part.pivot);
      }
    }
    const rule = part.evenodd ? 'evenodd' : 'nonzero';
    if (style.outlineWidth > 0 && !part.halo) ctx.stroke(part.path);
    ctx.fillStyle = style.colors[part.role] || style.fallback;
    ctx.fill(part.path, rule);
    if (moved) ctx.restore();
  }
  ctx.restore();
}

const isIdle = (p) => !p.rot && !p.dx && !p.dy && !p.kx && (p.sy === undefined || p.sy === 1) && (p.sx === undefined || p.sx === 1);

function applyPose(ctx, p, pivot) {
  const px = pivot[0], py = pivot[1];
  ctx.translate(px + (p.dx || 0), py + (p.dy || 0));
  if (p.rot) ctx.rotate(p.rot);
  const sx = p.sx === undefined ? 1 : p.sx, sy = p.sy === undefined ? 1 : p.sy;
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  if (p.kx) ctx.transform(1, 0, p.kx, 1, 0, 0);
  ctx.translate(-px, -py);
}

// Pose neutra com todas as partes que a figura anima (para reutilizar).
export function makePose(fig) {
  const mk = () => ({ rot: 0, dx: 0, dy: 0, sy: 1, sx: 1, kx: 0 });
  const pose = { _corpo: mk() };
  for (const part of fig.parts) {
    if (!pose[part.key]) pose[part.key] = mk();
    for (const c of part.chain) if (!pose[c.key]) pose[c.key] = mk();
  }
  // Lista de chaves (não enumerável), para repor sem alocar em cada frame.
  Object.defineProperty(pose, '_lista', { value: Object.values(pose), enumerable: false });
  return pose;
}

export function resetPose(pose) {
  const list = pose._lista;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    p.rot = 0; p.dx = 0; p.dy = 0; p.sy = 1; p.sx = 1; p.kx = 0;
  }
}

// Transforma (x, y) pela pose `p` à volta de `pivot` (igual a applyPose).
function poseXY(p, pivot, out) {
  const px = pivot[0], py = pivot[1];
  const sx = p.sx === undefined ? 1 : p.sx, sy = p.sy === undefined ? 1 : p.sy;
  let lx = out[0] - px;
  const ly0 = out[1] - py;
  if (p.kx) lx += p.kx * ly0;
  lx *= sx;
  const ly = ly0 * sy;
  const c = p.rot ? Math.cos(p.rot) : 1, s = p.rot ? Math.sin(p.rot) : 0;
  out[0] = px + (p.dx || 0) + lx * c - ly * s;
  out[1] = py + (p.dy || 0) + lx * s + ly * c;
}

// Posição no ecrã da âncora `name` com a pose atual (mãos, colo…). Escreve
// em `out` (sem alocar). Aplica por ordem: a parte, o pai, o corpo inteiro.
const ORIGIN = [0, 0];
export function figureAnchor(fig, name, pose, x, y, heightPx, flip, out) {
  const a = fig.anchors[name];
  if (!a) {
    out[0] = x;
    out[1] = y;
    return out;
  }
  out[0] = a.x;
  out[1] = a.y;
  if (pose) {
    if (a.key && pose[a.key]) poseXY(pose[a.key], a.keyPivot, out);
    for (let i = a.chain.length - 1; i >= 0; i--) {
      const q = pose[a.chain[i].key];
      if (q) poseXY(q, a.chain[i].pivot, out);
    }
    if (pose._corpo) poseXY(pose._corpo, ORIGIN, out);
  }
  const s = heightPx / fig.height;
  out[0] = x + out[0] * s * (flip ? -1 : 1);
  out[1] = y + out[1] * s;
  return out;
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
