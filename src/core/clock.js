// Relógio interno cíclico. Não usa a data real: só o tempo decorrido desde o
// arranque (performance.now), multiplicado pela velocidade, módulo o ciclo.
// O tempo é mantido sempre dentro de [0, ciclo), por isso não perde precisão
// mesmo depois de dias a correr.

export class Clock {
  constructor(cycleSeconds, startSeconds = 0) {
    this.cycle = cycleSeconds;
    this.t = 0;
    this.speed = 1;
    this.last = null;
    this.loops = 0; // ciclos completos desde o arranque (para rodar os temas)
    this.jump(startSeconds);
  }

  // Avança o relógio; devolve o dt real (segundos) desde o último tick.
  tick(nowMs) {
    if (this.last === null) this.last = nowMs;
    let dt = (nowMs - this.last) / 1000;
    this.last = nowMs;
    // Proteção contra saltos (separador em segundo plano, pausa do sistema).
    if (!(dt > 0)) dt = 0;
    if (dt > 1) dt = 1;
    const next = this.t + dt * this.speed;
    if (next >= this.cycle) this.loops += Math.floor(next / this.cycle);
    this.t = next % this.cycle;
    return dt;
  }

  jump(seconds) {
    const c = this.cycle;
    this.t = ((seconds % c) + c) % c;
  }

  get minute() {
    return this.t / 60;
  }
}
