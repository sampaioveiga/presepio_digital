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
  return {
    name: def.name,
    height: def.height,
    parts: def.parts.map((p) => ({
      id: p.id,
      role: p.role,
      pivot: p.pivot || [0, 0],
      evenodd: !!p.evenodd,
      halo: !!p.halo,
      path: new Path2D(p.d),
    })),
  };
}

// Prepara as cores de um tema para desenhar figuras (feito ao mudar de tema,
// nunca em cada frame).
export function figureStyle(themeFig, scaleColor) {
  const k = Number(themeFig.brilho ?? 1);
  const colors = {};
  for (const [role, hex] of Object.entries(themeFig.cores || {})) {
    if (!role.startsWith('_')) colors[role] = scaleColor(hex, k);
  }
  const outline = themeFig.contorno || {};
  return {
    colors,
    halos: themeFig.aureolas !== false,
    outlineColor: outline.cor || '#000000',
    outlineWidth: Number(outline.largura) || 0,
  };
}

// Desenha a figura com os pés em (x, y) e altura `heightPx`.
// `pose` (opcional): { idDaParte: { rot, dx, dy } } em radianos/unidades.
export function drawFigure(ctx, fig, style, x, y, heightPx, flip = false, pose = null) {
  const s = heightPx / fig.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -s : s, s);
  ctx.lineJoin = 'round';
  ctx.lineWidth = style.outlineWidth;
  ctx.strokeStyle = style.outlineColor;

  for (const part of fig.parts) {
    if (part.halo && !style.halos) continue;
    const p = pose && pose[part.id];
    if (p) {
      ctx.save();
      const [px, py] = part.pivot;
      ctx.translate(px + (p.dx || 0), py + (p.dy || 0));
      if (p.rot) ctx.rotate(p.rot);
      ctx.translate(-px, -py);
    }
    const rule = part.evenodd ? 'evenodd' : 'nonzero';
    if (style.outlineWidth > 0 && !part.halo) ctx.stroke(part.path);
    ctx.fillStyle = style.colors[part.role] || '#ff00ff';
    ctx.fill(part.path, rule);
    if (p) ctx.restore();
  }
  ctx.restore();
}
