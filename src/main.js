// Presépio Digital — arranque e ciclo de desenho.
//
// Tudo o que se vê é função do tempo do ciclo (0 até à duração do ciclo em timeline.json, hoje 60 min): o fim coincide com
// o início, saltar para um minuto é instantâneo e não há estado acumulado
// (bom para correr dias seguidos sem degradar).

import { Clock } from './core/clock.js';
import { loadConfig } from './core/config.js';
import { Attention } from './core/attention.js';
import { SceneBook, SceneDirector } from './core/cenas.js';
import { Events } from './core/events.js';
import { Narrative, derivedTracks } from './core/narrative.js';
import { ThemeRotation } from './core/themes.js';
import { Vida } from './core/vida.js';
import { Layout } from './core/layout.js';
import { clamp } from './core/math.js';
import { Timeline } from './core/timeline.js';
import { Angel } from './render/angel.js';
import { BethlehemStar } from './render/bethlehem-star.js';
import { Clouds } from './render/clouds.js';
import { HolyFamily } from './render/holy-family.js';
import { Hills } from './render/hills.js';
import { Village } from './render/village.js';
import { VillageFigures } from './render/villagers.js';
import { ShepherdDirector } from './render/shepherds.js';
import { MagiDirector } from './render/magi.js';
import { Fireflies } from './render/fireflies.js';
import { Moon } from './render/moon.js';
import { NightBirds } from './render/night-birds.js';
import { Procession } from './render/procession.js';
import { ShootingStar } from './render/shooting-star.js';
import { Sky } from './render/sky.js';
import { Calibration } from './ui/calibration.js';
import { CompositionView } from './ui/composition.js';
import { AgendaView, Benchmark, DebugOverlay, JumpBox, Toast, showError } from './ui/hud.js';

const $ = (id) => document.getElementById(id);

async function start() {
  const toast = new Toast($('toast'));

  let cfg;
  try {
    cfg = await loadConfig();
  } catch (e) {
    showError($('erro'), e.message);
    console.error(e);
    return;
  }
  for (const w of cfg.warnings) toast.show(w, 6000);

  const params = new URLSearchParams(location.search);
  const { settings } = cfg;
  const W = Math.round(settings.resolucao?.largura || 1280);
  const H = Math.round(settings.resolucao?.altura || 720);

  // ---------- canvas da cena ----------
  const canvas = $('cena');
  canvas.width = W;
  canvas.height = H;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d', { alpha: false });

  // ---------- motor ----------
  const timeline = new Timeline(cfg.timeline);
  if (timeline.warnings.length) toast.show('Avisos na linha do tempo — ver consola (F12).', 5000);
  const cycleSeconds = timeline.duration * 60;
  const startMinute = Number(params.get('minuto') ?? settings.minutoInicial ?? 0);
  const clock = new Clock(cycleSeconds, startMinute * 60);
  const fastSpeed = Number(settings.velocidadeRapida) || 24;
  // ?congelar pára o relógio (para capturas de ecrã em instantes exatos).
  if (params.has('congelar')) clock.speed = 0;

  const seed = Number(settings.semente) || 1;
  // Mini-cenas (fase 5): cada uma entra na agenda como um evento 'cena_<id>'.
  const sceneBook = new SceneBook(cfg.cenas, cfg.poses);
  for (const w of sceneBook.warnings) toast.show(`Cenas: ${w}`, 8000);
  const events = new Events({ ...cfg.events, ...sceneBook.eventConfig() }, seed, cycleSeconds);
  const attention = new Attention(cfg.atencao, seed, cycleSeconds);
  const sceneDirector = new SceneDirector(sceneBook, events, attention);
  if (params.has('olhar')) attention.debug = true; // ?olhar mostra as linhas de olhar (como a tecla A)
  // ?cena=id (e opcionalmente &cenat=segundos) arranca uma mini-cena logo ao
  // carregar, já nesse segundo da cena (para testes e capturas).
  const sceneParam = params.get('cena');
  const sceneStart = sceneParam ? sceneBook.scenes.find((s) => s.id === sceneParam) : null;
  if (sceneStart) events.get(sceneStart.event).trigger(clock.t - Number(params.get('cenat') ?? 0));
  const narrative = new Narrative(cfg.narrativa, cycleSeconds);
  for (const w of narrative.warnings) toast.show(`Narrativa: ${w}`, 8000);
  // anjo, pastores, magos e reforcoEstrela passam a vir da narrativa.
  for (const [name, fn] of Object.entries(derivedTracks(narrative))) timeline.derive(name, fn);
  // Condições da agenda que dependem da linha do tempo (o resto é da narrativa).
  events.setContext(narrative, (name, tt) =>
    name === 'ceuVisivel' ? timeline.value('estrelas', tt / 60) >= 0.35 : narrative.condition(name, tt),
  );
  events.ensure(0);
  const vida = new Vida(cfg.vida, seed, cycleSeconds);
  if (params.has('semvida')) vida.on = false;
  // ?sem=luzNasFiguras,brilhoLargo desliga efeitos individuais (para medir).
  for (const name of (params.get('sem') || '').split(',')) if (cfg.vida[name]) cfg.vida[name].ativo = false;
  // ?semaldeia desliga a aldeia toda (para medir/comparar).
  if (params.has('semaldeia')) cfg.aldeia.ativo = false;
  // ?semceu=nuvens,lua,feixe,… desliga elementos do céu (ceu.json), para medir.
  for (const name of (params.get('semceu') || '').split(',')) {
    if (name === 'tudo') {
      for (const k of ['estrelas', 'lua', 'nuvens', 'estrelasCadentes', 'chuva', 'rotacao']) if (cfg.ceu[k]) cfg.ceu[k].ativo = false;
      for (const k of ['feixe', 'cauda', 'raiosRotativos']) if (cfg.ceu.estrelaBelem?.[k]) cfg.ceu.estrelaBelem[k].ativo = false;
    } else if (cfg.ceu[name]) cfg.ceu[name].ativo = false;
    else if (cfg.ceu.estrelaBelem?.[name]) cfg.ceu.estrelaBelem[name].ativo = false;
  }
  const layout = new Layout(W, H, cfg.scene);
  const sky = new Sky(W, H, cfg.scene, seed, cycleSeconds, vida, cfg.ceu);
  const shooting = new ShootingStar(events, cfg.ceu, seed, cycleSeconds);
  const star = new BethlehemStar(cfg.scene, vida, seed, cycleSeconds, cfg.ceu);
  const moon = new Moon(cfg.ceu, vida);
  const clouds = new Clouds(cfg.ceu, vida, seed, cycleSeconds);
  const angel = new Angel(cfg.scene, vida, seed, cycleSeconds, narrative, events);
  const hills = new Hills(cfg.scene, vida, seed);
  const village = new Village(cfg.aldeia, vida, seed, cycleSeconds, narrative);
  const villagers = new VillageFigures(cfg.aldeia, events, vida, seed, cycleSeconds, village, narrative);
  const shepherds = new Procession(cfg.scene.pastores, timeline, events, cycleSeconds, vida, seed);
  const magi = new Procession(cfg.scene.magos, timeline, events, cycleSeconds, vida, seed + 1);
  const firstCamel = magi.members.find((m) => m.kind === 'camelo') || null;
  const firstShepherd = shepherds.members.find((m) => m.kind === 'pastor') || null;
  const P_ESTRELA = attention.id('estrela'), P_CADENTE = attention.id('cadente'), P_ANJO = attention.id('anjo');
  const P_ANJOTELHADO = attention.id('anjoTelhado');
  const P_CORUJA = attention.id('coruja'), P_CAMELO = attention.id('camelo'), P_PASTOR = attention.id('pastor');
  // Máscara da casota (calibração): recorta o que passa por trás dela.
  const casotaMask = { clipOutside: (c, l) => l.clipOutside(c) };
  const family = new HolyFamily(cfg.scene, events, vida, seed, cycleSeconds, sceneDirector, attention);
  // Os pastores seguem a narrativa (colinas, anunciação, fogueira, retirada).
  const shepherdDirector = new ShepherdDirector(narrative, cfg.scene, cfg.narrativa, vida, events, seed, cycleSeconds, sceneDirector, attention);
  shepherds.director = shepherdDirector;
  shepherds.hills = hills;
  const fireflies = new Fireflies(cfg.scene, events, seed, cycleSeconds);
  const magiDirector = new MagiDirector(narrative, cfg.scene, cfg.narrativa, vida, seed, cycleSeconds, sceneDirector, attention);
  magi.director = magiDirector;
  const birds = new NightBirds(cfg.scene, events, vida, seed, cycleSeconds);
  const themed = [sky, shooting, star, moon, clouds, village, villagers, hills, angel, shepherds, shepherdDirector, magi, magiDirector, family, birds, fireflies];

  // ---------- temas ----------
  // Um tema por ciclo (1-2-3-4-1…), com transição suave na emenda.
  const rotation = new ThemeRotation(cfg.themeNames, cfg.themes, settings, cycleSeconds);
  let themeName = params.get('tema') || settings.tema || cfg.themeNames[0];
  if (!cfg.themes[themeName]) themeName = cfg.themeNames[0];
  rotation.setCurrent(themeName, 0);
  const applyTheme = (theme) => {
    for (const r of themed) r.setTheme(theme);
  };
  applyTheme(rotation.update(clock.t, clock.loops, cycleSeconds) || cfg.themes[themeName]);

  // ---------- calibração ----------
  const calibration = new Calibration({
    canvas,
    overlay: $('overlay'),
    help: $('ajuda'),
    W,
    H,
    data: cfg.calibration,
    onChange: (casota, mask, openings) => {
      layout.setCasota(casota);
      layout.setMask(mask, openings);
    },
    toast: (msg, ms) => toast.show(msg, ms),
  });

  if (params.has('calibrar')) calibration.enter();

  // ---------- pré-visualização ----------
  const debug = new DebugOverlay($('debug'), params.has('debug') || !!settings.debugAoArrancar);
  const jumpTo = (minute) => {
    clock.jump(minute * 60);
    toast.show(`Minuto ${minute.toFixed(minute % 1 ? 2 : 0)} — ${narrative.phaseName(clock.t) || 'calma'}`);
  };
  const jumpBox = new JumpBox($('saltar'), jumpTo);
  const agendaView = new AgendaView($('agenda'), cycleSeconds);
  const composition = new CompositionView(cfg.aldeia);
  if (params.has('composicao')) composition.toggle();
  if (params.has('agenda')) agendaView.toggle();

  window.addEventListener('keydown', (e) => {
    if (jumpBox.open) return;
    if (calibration.handleKey(e)) {
      e.preventDefault();
      return;
    }
    const k = e.key;
    if (k === 'c' || k === 'C') {
      calibration.toggle();
    } else if (k === 'd' || k === 'D') {
      debug.toggle();
    } else if (k === 'f' || k === 'F') {
      clock.speed = clock.speed === 1 ? fastSpeed : 1;
      toast.show(clock.speed === 1 ? 'Velocidade normal' : `Modo acelerado ×${fastSpeed}`);
    } else if (k === 'v' || k === 'V') {
      vida.on = !vida.on;
      toast.show(vida.on ? 'Vida: ligada (efeitos da fase 1)' : 'Vida: desligada (como no marco 2)');
    } else if (k === 'b' || k === 'B') {
      bench.start(vida.on ? 'vida ligada' : 'vida desligada');
      toast.show('A medir durante 10 s… (não mexer)', 3000);
    } else if (k === 'k' || k === 'K') {
      composition.toggle();
      toast.show(composition.visible ? 'Composição: visível (K para esconder)' : 'Composição: escondida');
    } else if (k === 'l' || k === 'L') {
      agendaView.toggle();
    } else if (k === 'e' || k === 'E') {
      const name = events.triggerNext(clock.t);
      toast.show(name ? `Evento: ${name}` : 'Não há eventos configurados');
    } else if (k === 'a' || k === 'A') {
      attention.debug = !attention.debug;
      toast.show(attention.debug ? 'Atenção: linhas de olhar visíveis (A para esconder)' : 'Atenção: linhas escondidas');
    } else if (k === 'j' || k === 'J') {
      const name = sceneDirector.triggerNext(clock.t, events);
      toast.show(name ? `Mini-cena: ${name}` : 'Não há mini-cenas configuradas');
    } else if (k === 'g' || k === 'G') {
      jumpBox.show();
    } else if (k === 't' || k === 'T') {
      // Passa já ao tema seguinte; a rotação continua a partir dele.
      const cur = cfg.themeNames.indexOf(rotation.nameAt(clock.loops));
      themeName = cfg.themeNames[(cur + 1) % cfg.themeNames.length];
      rotation.setCurrent(themeName, clock.loops);
      toast.show(`Tema: ${cfg.themes[themeName].nome || themeName}`);
    } else if (k === 'ArrowRight' || k === 'ArrowLeft') {
      const step = (e.shiftKey ? 5 : 1) * (k === 'ArrowRight' ? 1 : -1);
      jumpTo((((Math.floor(clock.minute) + step) % timeline.duration) + timeline.duration) % timeline.duration);
    } else if (k >= '0' && k <= '9') {
      // 1..n = início de cada fase; 0 = minuto 0
      const n = Number(k);
      // 1..n = início de cada momento guiado; 0 = minuto 0
      if (n === 0) jumpTo(0);
      else if (narrative.moments[n - 1]) jumpTo(narrative.moments[n - 1].start / 60);
      else return;
    } else {
      return;
    }
    e.preventDefault();
  });

  // ---------- ciclo de desenho ----------
  const brightness = clamp(Number(settings.brilhoGlobal ?? 1), 0, 1);
  const fpsMax = Number(settings.fpsMaximo) || 0;
  const minInterval = fpsMax > 0 ? 1000 / fpsMax : 0;
  let lastDraw = -Infinity;
  const trackNames = [...timeline.tracks.keys()];
  const trackValues = trackNames.map((n) => [n, 0]); // reutilizado (sem alocar por frame)
  const debugInfo = { t: 0, phase: '', theme: '', speed: 1, tracks: trackValues, events: null, cenas: null, olhar: '', vida: '', bench: '' };
  const bench = new Benchmark((result) => toast.show(result, 12000));

  function frame(now) {
    requestAnimationFrame(frame);
    // Limite de FPS (com tolerância de 1 ms para o vsync).
    if (now - lastDraw < minInterval - 1) return;
    lastDraw = now;

    const t0 = performance.now();
    clock.tick(now);
    const t = clock.t;
    const minute = t / 60;
    vida.update(t, H / 720);
    events.ensure(clock.loops);
    const nextTheme = rotation.update(t, clock.loops, cycleSeconds);
    if (nextTheme) applyTheme(nextTheme);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Camadas, de trás para a frente.
    sky.drawBackground(ctx, layout);
    const starsVisible = timeline.value('estrelas', minute);
    // Céu (Fase 2): a estrela e a lua calculam a posição primeiro, porque o
    // campo de estrelas e as nuvens dependem delas.
    star.update(t, timeline.value('estrelaBelem', minute), timeline.value('reforcoEstrela', minute), layout);
    sky.setExclusion(star.x, star.y, star.s * Number(cfg.ceu.estrelas?.raioLivreEstrela ?? 2.2));
    moon.update(t, layout, star);
    sky.drawStars(ctx, t, starsVisible, layout);
    moon.draw(ctx, layout);
    clouds.draw(ctx, t, layout, moon, star);
    shooting.draw(ctx, t, starsVisible, layout, star);
    birds.drawSky(ctx, t, layout, starsVisible);
    village.draw(ctx, t, layout, moon);
    if (village.on) {
      // Posição atual da caravana (para os aldeões a seguirem com o olhar).
      villagers.magiX = firstCamel ? firstCamel.px : undefined;
      villagers.draw(ctx, t, layout, casotaMask);
    }
    hills.draw(ctx, layout);
    village.drawFront(ctx, t, layout, hills);
    // Clímax dos Reis: feixe e manjedoura no máximo (sobe e desce devagar).
    const climax = timeline.value('climax', minute);
    const feixe = timeline.value('feixe', minute);
    star.drawBack(ctx, t, feixe + (1 - feixe) * climax, layout);
    star.drawCore(ctx, t);
    angel.draw(ctx, t, timeline.value('anjo', minute), layout);
    shepherds.draw(ctx, t, layout);
    magi.draw(ctx, t, layout);
    const luzM = timeline.value('luzManjedoura', minute);
    // Atenção: pontos de interesse fora da casota (para as personagens olharem).
    attention.ensure(events, narrative, clock.loops);
    attention.setPoint(P_ESTRELA, star.x, star.y, true);
    attention.setPoint(P_CADENTE, shooting.focusX || 0, shooting.focusY || 0, !!shooting.focusOn);
    attention.setPoint(P_ANJO, angel.focusX || 0, angel.focusY || 0, !!angel.focusOn);
    attention.setPoint(P_ANJOTELHADO, angel.roofX || 0, angel.roofY || 0, !!angel.roofOn);
    attention.setPoint(P_CORUJA, birds.owlX || 0, birds.owlY || 0, !!birds.owlOn);
    attention.setPoint(P_CAMELO, firstCamel ? firstCamel.px : 0, firstCamel ? firstCamel.py - (firstCamel.hp || 0) * 0.7 : 0, !!firstCamel && !!firstCamel.visible && timeline.value('magos', minute) > 0.05);
    attention.setPoint(P_PASTOR, firstShepherd ? firstShepherd.px : 0, firstShepherd ? firstShepherd.py - (firstShepherd.hp || 0) * 0.85 : 0, !!firstShepherd && !!firstShepherd.visible && timeline.value('pastores', minute) > 0.05);
    family.draw(ctx, t, luzM + (Number(cfg.narrativa.efeitosReis?.luzClimax ?? 1.25) - luzM) * climax, layout);
    family.drawSpill(ctx, layout, cfg.aldeia.luzDerrama);
    fireflies.draw(ctx, t, layout);
    birds.drawOwl(ctx, t, layout, casotaMask);
    angel.drawRoof(ctx, t, layout);

    if (brightness < 1) {
      ctx.globalAlpha = 1 - brightness;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    if (attention.debug) attention.drawDebug(ctx);
    composition.draw(ctx, layout, cfg.scene, cfg.ceu, hills);
    calibration.drawScene(ctx, layout);
    bench.frame(now, performance.now() - t0);

    if (debug.visible) {
      debugInfo.t = t;
      debugInfo.phase = narrative.phaseName(t);
      debugInfo.theme = rotation.current;
      debugInfo.speed = clock.speed;
      for (const tv of trackValues) tv[1] = timeline.value(tv[0], minute);
      debugInfo.events = events;
      debugInfo.cenas = sceneDirector.describe(t);
      debugInfo.olhar = attention.describe();
      debugInfo.vida = vida.status();
      debugInfo.bench = bench.last;
    }
    debug.frame(now, debugInfo);
    agendaView.frame(now, t, events, narrative);
  }
  requestAnimationFrame(frame);
  // ?medir: mede 10 s logo ao arrancar (útil no Pi, sem teclado).
  if (params.has('medir')) setTimeout(() => bench.start(vida.on ? 'vida ligada' : 'vida desligada'), 3000);

  // Acesso pela consola do browser, útil para testes.
  window.presepio = { attention, sceneDirector, family, village, narrative, moon, clouds, star, clock, timeline, layout, calibration, applyTheme, rotation, events, vida, bench };
}

start();
