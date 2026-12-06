// Carrega todos os ficheiros de configuração (JSON locais, servidos por
// server/serve.py). Os erros indicam o ficheiro, para ser fácil corrigir
// uma vírgula esquecida.

async function loadJSON(path) {
  let res;
  try {
    res = await fetch(path, { cache: 'no-store' });
  } catch (e) {
    throw new Error(`${path}: não foi possível ler (o servidor local está a correr?)`);
  }
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${path}: JSON inválido — ${e.message}`);
  }
}

export const DEFAULT_CALIBRATION = {
  cantos: [[0, 0], [1, 0], [1, 1], [0, 1]],
  casota: { x: 0.4, y: 0.42, w: 0.2, h: 0.4 },
  // Máscara e aberturas em unidades da casota (0..1 dentro do retângulo).
  mascara: [[0, 1], [0, 0.3], [0.5, 0], [1, 0.3], [1, 1]],
  aberturas: [{ id: 'porta', pontos: [[0.4, 1], [0.4, 0.55], [0.6, 0.55], [0.6, 1]] }],
};

export async function loadConfig() {
  const settings = await loadJSON('config/settings.json');
  const themeNames = Array.isArray(settings.temas) && settings.temas.length ? settings.temas : ['noite'];

  const [timeline, scene, events, vida, ceu, narrativa, aldeia, cenas, poses, atencao, themeList] = await Promise.all([
    loadJSON('config/timeline.json'),
    loadJSON('config/scene.json'),
    loadJSON('config/eventos.json'),
    loadJSON('config/vida.json'),
    loadJSON('config/ceu.json'),
    loadJSON('config/narrativa.json'),
    loadJSON('config/aldeia.json'),
    loadJSON('config/cenas.json'),
    loadJSON('config/poses.json'),
    loadJSON('config/atencao.json'),
    Promise.all(themeNames.map((n) => loadJSON(`config/themes/${n}.json`))),
  ]);

  let calibration;
  const warnings = [];
  try {
    calibration = await loadJSON('config/calibration.json');
  } catch (e) {
    warnings.push(`${e.message}. A usar calibração por omissão.`);
    calibration = structuredClone(DEFAULT_CALIBRATION);
  }

  const themes = {};
  themeNames.forEach((n, i) => (themes[n] = themeList[i]));

  return { settings, timeline, scene, events, vida, ceu, narrativa, aldeia, cenas, poses, atencao, calibration, themes, themeNames, warnings };
}
