// Converte coordenadas "da casota" (scene.json) em píxeis da imagem.
// x: 0 = lado esquerdo da casota, 1 = lado direito.
// y: 0 = topo da casota, 1 = base.
// A versão aumenta sempre que a casota muda, para os renderizadores
// saberem quando refazer o que têm em cache.

export class Layout {
  constructor(width, height, scene) {
    this.W = width;
    this.H = height;
    this.scene = scene;
    this.version = 0;
    this.maskU = [[0, 0], [1, 0], [1, 1], [0, 1]];
    this.openU = [];
    this.setCasota({ x: 0.4, y: 0.42, w: 0.2, h: 0.4 });
  }

  // Máscara (polígono) e aberturas da casota, em unidades da casota.
  setMask(mask, openings) {
    if (Array.isArray(mask) && mask.length >= 3) this.maskU = mask.map((p) => [p[0], p[1]]);
    if (Array.isArray(openings)) this.openU = openings.map((o) => ({ id: o.id, pts: (o.pontos || []).map((p) => [p[0], p[1]]) }));
    this._rebuildMask();
    this.version++;
  }

  _rebuildMask() {
    const P = (u) => [this.px(u[0]), this.py(u[1])];
    this.maskPx = (this.maskU || []).map(P);
    const mp = new Path2D();
    this.maskPx.forEach(([x, y], i) => (i ? mp.lineTo(x, y) : mp.moveTo(x, y)));
    mp.closePath();
    this.maskPath = mp;
    // Recorte "tudo menos a casota" (evenodd).
    const out = new Path2D();
    out.rect(0, 0, this.W, this.H);
    out.addPath(mp);
    this.outsidePath = out;
    // Ponto mais alto do telhado (onde acaba o feixe da estrela).
    let top = this.maskPx[0] || [this.cx + this.cw / 2, this.cy];
    for (const p of this.maskPx) if (p[1] < top[1]) top = p;
    this.roofX = top[0];
    this.roofY = top[1];
    this.openPx = (this.openU || []).map((o) => {
      const pts = o.pts.map(P);
      let cx = 0, cy = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of pts) {
        cx += x; cy += y;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      const n = Math.max(1, pts.length);
      return { id: o.id, pts, cx: cx / n, cy: cy / n, size: Math.max(x1 - x0, y1 - y0) };
    });
  }

  // Recorta o contexto para desenhar só FORA da casota (o que passa por trás).
  clipOutside(ctx) {
    ctx.clip(this.outsidePath, 'evenodd');
  }

  setCasota(c) {
    this.cx = c.x * this.W;
    this.cy = c.y * this.H;
    this.cw = c.w * this.W;
    this.ch = c.h * this.H;
    this.horizonY = this.py(Number(this.scene.horizonte ?? 1));
    if (this.maskU) this._rebuildMask();
    this.version++;
  }

  px(ux) {
    return this.cx + ux * this.cw;
  }

  py(uy) {
    return this.cy + uy * this.ch;
  }

  // Altura em píxeis de uma fração da altura da casota.
  size(f) {
    return f * this.ch;
  }
}
