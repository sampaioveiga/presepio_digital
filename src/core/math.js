export const TAU = Math.PI * 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
export const smoothstep = (k) => k * k * (3 - 2 * k);

// PRNG determinístico (mulberry32). Mesma semente → mesma sequência.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hash de inteiros → [0, 1). Útil para eventos "aleatórios" reproduzíveis
// por intervalo de tempo (o mesmo minuto dá sempre o mesmo resultado).
export function hash01(a, b = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Frequência angular (rad/s) de um período "arredondado" para dividir o
// ciclo exatamente. Assim qualquer oscilação termina o ciclo na mesma fase
// em que começou, e a emenda fim→início é invisível.
export function loopFrequency(periodSeconds, cycleSeconds = 3600) {
  const k = Math.max(1, Math.round(cycleSeconds / periodSeconds));
  return (TAU * k) / cycleSeconds;
}

export function parseHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return [255, 0, 255]; // magenta = cor inválida, fácil de ver
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Cor CSS com o brilho multiplicado (0..1 escurece).
export function scaleColor(hex, k) {
  const [r, g, b] = parseHex(hex);
  const f = clamp(k, 0, 4);
  return `rgb(${Math.min(255, Math.round(r * f))}, ${Math.min(255, Math.round(g * f))}, ${Math.min(255, Math.round(b * f))})`;
}

// Mistura duas cores #RRGGBB (k = 0 → a, 1 → b) e multiplica pelo brilho.
export function mixColor(hexA, hexB, k, bright = 1) {
  const a = parseHex(hexA), b = parseHex(hexB);
  const f = clamp(bright, 0, 4);
  const c = (i) => Math.min(255, Math.round((a[i] + (b[i] - a[i]) * k) * f));
  return `rgb(${c(0)}, ${c(1)}, ${c(2)})`;
}

export function rgba(hex, alpha) {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Canvas auxiliar (fora do ecrã) para sprites pré-desenhados.
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

// Sprite de brilho radial (círculo com queda suave), desenhado uma única vez.
export function glowSprite(size, hex, stops) {
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  for (const [pos, alpha] of stops) grad.addColorStop(pos, rgba(hex, alpha));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}
