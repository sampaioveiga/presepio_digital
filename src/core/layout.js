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
    this.setCasota({ x: 0.4, y: 0.42, w: 0.2, h: 0.4 });
  }

  setCasota(c) {
    this.cx = c.x * this.W;
    this.cy = c.y * this.H;
    this.cw = c.w * this.W;
    this.ch = c.h * this.H;
    this.horizonY = this.py(Number(this.scene.horizonte ?? 1));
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
