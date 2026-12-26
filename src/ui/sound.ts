import { Tape } from './tape.ts';

/** Весь звук считается в браузере, файлов нет. Пока человек не включил, ничего не создаётся. */
export type Sfx =
  | 'clap'
  | 'flap'
  | 'key'
  | 'thud'
  | 'spiral'
  | 'lamp'
  | 'shutter'
  | 'brush'
  | 'tick'
  | 'motor'
  | 'drop'
  | 'coin'
  | 'fuse'
  | 'creak'
  | 'gate'
  | 'ride'
  | 'ding'
  | 'slat'
  | 'clink'
  | 'coil'
  | 'crash'
  | 'tray'
  | 'card'
  | 'pop'
  | 'splash'
  | 'peg'
  | 'cord'
  | 'needle'
  | 'scratch'
  | 'skip';

const CHORDS = [
  [50, 57, 60, 64, 69], // Dm9
  [43, 55, 59, 62, 69], // G13
  [48, 55, 59, 64, 67], // Cmaj7
  [45, 55, 60, 64, 71], // Am9
] as const;
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

export class Sound {
  on = false;
  private c: AudioContext | null = null;
  private master!: GainNode;
  private music!: BiquadFilterNode;
  private fx!: GainNode;
  private noise!: AudioBuffer;
  private meter!: AnalyserNode;
  private readonly data = new Uint8Array(64);
  private bar = 0;
  private next = 0;
  private timer = 0;
  private place = '';
  private last = new Map<Sfx, number>();
  readonly watch: ((on: boolean) => void)[] = [];

  async toggle(want = !this.on) {
    this.on = want;
    if (want) {
      this.c ??= this.build();
      await this.c.resume();
      this.master.gain.setTargetAtTime(0.75, this.c.currentTime, 0.25);
      this.next = Math.max(this.next, this.c.currentTime + 0.08);
      clearInterval(this.timer);
      this.timer = window.setInterval(() => this.plan(), 120);
      this.play('clap');
    } else if (this.c) {
      this.master.gain.setTargetAtTime(0, this.c.currentTime, 0.08);
      clearInterval(this.timer);
      const c = this.c;
      setTimeout(() => !this.on && void c.suspend(), 500);
    }
    this.watch.forEach((f) => f(want));
  }

  hush(hidden: boolean) {
    if (!this.c || !this.on) return;
    void (hidden ? this.c.suspend() : this.c.resume());
  }

  private build() {
    const c = new AudioContext();
    this.master = c.createGain();
    this.master.gain.value = 0;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 6;
    this.meter = c.createAnalyser();
    this.meter.fftSize = 128;
    this.master.connect(limit).connect(this.meter).connect(c.destination);
    this.music = c.createBiquadFilter();
    this.music.type = 'lowpass';
    this.music.frequency.value = 900;
    this.music.Q.value = 0.4;
    const mg = c.createGain();
    mg.gain.value = 0.55;
    this.music.connect(mg).connect(this.master);
    this.fx = c.createGain();
    this.fx.gain.value = 0.8;
    this.fx.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // треск пластинки
    const crackle = c.createBuffer(1, c.sampleRate * 4, c.sampleRate),
      k = crackle.getChannelData(0);
    for (let i = 0; i < k.length; i++) k[i] = Math.random() < 0.00035 ? (Math.random() * 2 - 1) * 0.7 : (Math.random() * 2 - 1) * 0.012;
    const cr = c.createBufferSource(),
      hp = c.createBiquadFilter();
    cr.buffer = crackle;
    cr.loop = true;
    hp.type = 'highpass';
    hp.frequency.value = 1400;
    cr.connect(hp).connect(mg);
    cr.start();
    return c;
  }

  private voice(f: number, t: number, len: number, gain: number, to: AudioNode, kind: OscillatorType = 'sine', attack = 0.01) {
    const c = this.c!,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = kind;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + len + 0.05);
    return o;
  }

  private hiss(t: number, len: number, gain: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass', to: AudioNode = this.fx) {
    const c = this.c!,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(to);
    s.start(t, Math.random());
    s.stop(t + len + 0.05);
    return { f, g };
  }

  /** Пластинка «обо мне»: музыку под иглой крутит рука. Партий ещё нет, и играет обычная музыка, а рука её глушит. */
  spin(near: boolean, pos: number, rate: number, track: number, held: boolean) {
    const c = this.c;
    if (!c || !this.on || c.state !== 'running') return;
    this.tape ??= new Tape(c, this.music, this.noise);
    if (near) void this.tape.load();
    this.tape.follow(near, pos, rate, track, held);
    const dull = near && !this.tape.ready && Math.abs(rate) < 0.3;
    if (dull === this.dull) return;
    this.dull = dull;
    if (this.place === 'about') this.music.frequency.setTargetAtTime(dull ? 400 : 9000, c.currentTime, 0.08);
  }
  private tape: Tape | null = null;
  private dull = false;

  /** Клавишные, бас и щётки: 76 ударов в минуту, четыре аккорда по кругу. */
  private plan() {
    const c = this.c;
    if (!c || c.state !== 'running') return;
    // играет сама пластинка: общая музыка ждёт
    if (this.tape?.on) {
      this.next = c.currentTime + 0.15;
      return;
    }
    const beat = 60 / 76;
    while (this.next < c.currentTime + 0.4) {
      const t = this.next,
        ch = CHORDS[this.bar % 4]!;
      ch.slice(1).forEach((n, i) => {
        for (const [dt, g] of [
          [0, 0.075],
          [beat * 2.5, 0.045],
        ] as const) {
          const at = t + dt + i * 0.018;
          this.voice(hz(n), at, 2.6, g, this.music, 'sine', 0.012);
          this.voice(hz(n) * 2.003, at, 0.8, g * 0.35, this.music, 'triangle', 0.006);
        }
      });
      this.voice(hz(ch[0] - 12), t, 1.1, 0.24, this.music, 'triangle', 0.02);
      this.voice(hz(ch[0] - 12), t + beat * 1.5, 0.6, 0.14, this.music, 'triangle', 0.02);
      this.voice(hz(ch[2] - 12), t + beat * 3, 0.7, 0.12, this.music, 'triangle', 0.02);
      const song = [0, 2, 4, 3, 1, 4, 2, 3];
      if (this.bar % 2) for (let i = 0; i < 3; i++) this.voice(hz(ch[song[(this.bar + i) % 8]! % 5]! + 12), t + beat * (1 + i * 0.75), 1.1, 0.035, this.music);
      for (let i = 0; i < 8; i++) this.hiss(t + beat * 0.5 * i + (i % 2 ? 0.03 : 0), 0.05, i % 2 ? 0.05 : 0.028, 8200, 0.8, 'highpass', this.music);
      for (const k of [1, 3]) this.hiss(t + beat * k, 0.13, 0.11, 1900, 0.7, 'bandpass', this.music);
      const kick = this.voice(120, t, 0.28, 0.36, this.music);
      kick.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      this.next += beat * 4;
      this.bar++;
    }
  }

  /** Музыка слышна по-разному: у пластинки целиком, в комнатах за стеной, в тёмной комнате из-под воды. */
  at(place: string) {
    if (place === this.place) return;
    this.place = place;
    if (!this.c) return;
    const f = place === 'about' ? 9000 : place === 'faq' ? 260 : place === 'hero' || place === 'yours' || place === 'crew' ? 2600 : 1100;
    this.music.frequency.setTargetAtTime(f, this.c.currentTime, 0.35);
  }

  play(name: Sfx, power = 1) {
    const c = this.c;
    if (!c || !this.on || c.state !== 'running') return;
    const t = c.currentTime + 0.004;
    if (t - (this.last.get(name) ?? -1) < (name === 'flap' || name === 'slat' ? 0.03 : 0.045)) return;
    this.last.set(name, t);
    switch (name) {
      case 'clap':
        this.hiss(t, 0.07, 0.9 * power, 2100, 0.9);
        this.voice(610, t, 0.09, 0.4 * power, this.fx, 'square', 0.001);
        this.hiss(t + 0.02, 0.28, 0.12 * power, 900, 0.5);
        break;
      case 'flap':
        for (let i = 0; i < 9 * power; i++) this.hiss(t + i * 0.021 + Math.random() * 0.01, 0.018, 0.16 + Math.random() * 0.1, 2600 + Math.random() * 2200, 3);
        break;
      case 'key':
        this.hiss(t, 0.022, 0.4, 3400, 2);
        this.voice(190, t, 0.05, 0.22, this.fx, 'sine', 0.002);
        break;
      case 'tick':
        this.hiss(t, 0.012, 0.09 * power, 5200, 3);
        break;
      case 'coin':
        for (const [i, f] of [2350, 3140, 4710].entries()) this.voice(f, t + i * 0.012, 0.5 - i * 0.1, 0.07, this.fx);
        break;
      case 'spiral': {
        const o = this.voice(74, t, 1.15, 0.13, this.fx, 'sawtooth', 0.08);
        o.frequency.linearRampToValueAtTime(82, t + 1);
        for (let i = 0; i < 11; i++) this.hiss(t + i * 0.1, 0.03, 0.07, 1500, 5);
        break;
      }
      // автомат: power у пружины это длина в секундах, у остальных сила
      case 'coil': {
        const o = this.voice(74, t, power + 0.08, 0.12, this.fx, 'sawtooth', 0.06);
        o.frequency.linearRampToValueAtTime(84, t + power);
        for (let i = 0; i < power / 0.085; i++) this.hiss(t + i * 0.085, 0.03, 0.05 + 0.03 * Math.random(), 1500, 5);
        this.voice(310, t + power * 0.8, 0.16, 0.028, this.fx, 'sawtooth', 0.03).frequency.linearRampToValueAtTime(250, t + power * 0.8 + 0.15);
        break;
      }
      case 'crash': {
        // коробка о лоток: глухой удар, лист железа, дребезг соседей
        const p = Math.min(1.1, power),
          o = this.voice(150, t, 0.34, 0.9 * p, this.fx, 'sine', 0.002);
        o.frequency.exponentialRampToValueAtTime(44, t + 0.16);
        for (const [f, len, g] of [
          [180, 0.5, 0.1],
          [262, 0.42, 0.07],
          [410, 0.3, 0.05],
        ] as const)
          this.voice(f, t, len, g * p, this.fx, 'triangle', 0.002);
        this.hiss(t, 0.16, 0.5 * p, 900, 0.6);
        this.hiss(t + 0.03, 0.22, 0.2 * p, 300, 0.8);
        for (let i = 0; i < 5; i++) this.hiss(t + 0.09 + i * 0.07, 0.012, (0.09 * p) / 1.4 ** i, 5200, 3);
        break;
      }
      case 'tray':
        this.hiss(t, 0.03, 0.35, 1300, 3);
        this.voice(230, t, 0.12, 0.1, this.fx, 'square', 0.002);
        this.hiss(t + 0.09, 0.02, 0.2, 1900, 4);
        break;
      case 'card':
        for (let i = 0; i < 5; i++) this.hiss(t + i * 0.028, 0.035, (0.18 - i * 0.022) * power, 700 + Math.random() * 1100, 1.2);
        break;
      case 'pop': {
        // комната расправляется: щелчки сгибов всё чаще и выше, потом аккорд
        let at = t;
        for (let i = 0; i < 14; i++) {
          this.hiss(at, 0.014, 0.12 * power, 900 + i * 120, 3);
          at += 0.045 - i * 0.0018;
        }
        for (const n of [57, 64, 69]) this.voice(hz(n), t + 0.1, 1.4, 0.06 * power, this.fx, 'sine', 0.25);
        break;
      }
      case 'thud': {
        const o = this.voice(140, t, 0.3, 0.75 * power, this.fx, 'sine', 0.002);
        o.frequency.exponentialRampToValueAtTime(48, t + 0.16);
        this.hiss(t, 0.12, 0.4 * power, 420, 0.7);
        break;
      }
      case 'lamp':
        this.hiss(t, 0.03, 0.5, 1700, 4);
        this.voice(100, t, 0.5, 0.05, this.fx, 'sawtooth', 0.01);
        this.voice(200, t + 0.02, 0.35, 0.03, this.fx, 'square', 0.01);
        break;
      case 'shutter':
        this.hiss(t, 0.02, 0.5, 4200, 1.6);
        this.hiss(t + 0.055, 0.03, 0.42, 2600, 1.6);
        break;
      case 'brush': {
        const { f, g } = this.hiss(t, 1.2, 0.001, 500, 0.8);
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.34 * power, t + 0.4);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
        f.frequency.linearRampToValueAtTime(1800, t + 0.5);
        break;
      }
      case 'motor': {
        const o = this.voice(58, t, 1.5, 0.12 * power, this.fx, 'sawtooth', 0.2);
        o.frequency.linearRampToValueAtTime(92, t + 0.5);
        o.frequency.linearRampToValueAtTime(60, t + 1.4);
        break;
      }
      case 'slat':
        this.hiss(t, 0.03, 0.16 * power, 1500 + Math.random() * 700, 4);
        this.voice(210, t, 0.04, 0.05 * power, this.fx, 'square', 0.001);
        break;
      case 'clink': {
        // деталь о бетон: короткий звон и глухой стук
        const f = 1700 + Math.random() * 2600;
        this.voice(f, t, 0.35, 0.05 * power, this.fx, 'sine', 0.001);
        this.voice(f * 2.76, t, 0.14, 0.02 * power, this.fx, 'sine', 0.001);
        this.hiss(t, 0.03, 0.22 * power, 900 + f * 0.2, 1.4);
        break;
      }
      // лифт в меню: решётка щёлкает звеньями, кабина гудит, этаж отвечает звонком
      case 'gate':
        for (let i = 0; i < 12; i++) this.hiss(t + i * 0.024 * (1 - i * 0.02), 0.016, 0.13 * power, 3400 + (i % 3) * 420, 4);
        this.voice(120, t + 0.3, 0.16, 0.32 * power, this.fx, 'sine', 0.002);
        break;
      case 'ride': {
        const o = this.voice(46, t, 0.62, 0.11 * power, this.fx, 'sawtooth', 0.05);
        o.frequency.linearRampToValueAtTime(66, t + 0.26);
        o.frequency.linearRampToValueAtTime(44, t + 0.58);
        this.hiss(t, 0.5, 0.06 * power, 300, 0.6);
        break;
      }
      case 'ding':
        this.voice(1318, t, 0.7, 0.055 * power, this.fx);
        this.voice(1976, t + 0.01, 0.45, 0.028 * power, this.fx);
        break;
      case 'fuse':
        // пробки: щелчок рубильника и гул, который оборвался
        this.hiss(t, 0.05, 0.6 * power, 2600, 1.2);
        this.voice(100, t, 0.18, 0.12 * power, this.fx, 'square', 0.001);
        this.voice(46, t, 0.9, 0.4 * power, this.fx, 'sine', 0.004);
        break;
      case 'creak': {
        // фанера скрипнула и пошла назад
        const o = this.voice(210, t, 0.42, 0.05 * power, this.fx, 'sawtooth', 0.05);
        o.frequency.linearRampToValueAtTime(120, t + 0.4);
        this.hiss(t + 0.05, 0.3, 0.05 * power, 900, 6);
        break;
      }
      case 'splash': {
        const { f } = this.hiss(t, 0.42, 0.2 * power, 760, 0.8);
        f.frequency.exponentialRampToValueAtTime(280, t + 0.36);
        break;
      }
      case 'peg':
        this.hiss(t, 0.014, 0.35 * power, 3800, 3);
        this.voice(900, t, 0.04, 0.11 * power, this.fx, 'square', 0.001);
        this.hiss(t + 0.05, 0.02, 0.16 * power, 2400, 4);
        break;
      case 'cord':
        this.hiss(t, 0.035, 0.22 * power, 2600, 2);
        this.hiss(t + 0.06, 0.03, 0.5 * power, 1700, 4);
        this.voice(100, t + 0.06, 0.5, 0.05, this.fx, 'sawtooth', 0.01);
        break;
      case 'needle':
        this.voice(70, t, 0.1, 0.5 * power, this.fx, 'sine', 0.002);
        this.hiss(t, 0.05, 0.35 * power, 900, 1);
        for (let i = 0; i < 5; i++) this.hiss(t + 0.08 + Math.random() * 1.1, 0.005, 0.12 * power, 5200, 4);
        break;
      case 'scratch': {
        const { f } = this.hiss(t, 0.16, 0.22 * power, 700, 1.6);
        f.frequency.exponentialRampToValueAtTime(1900, t + 0.12);
        break;
      }
      case 'skip':
        this.hiss(t, 0.014, 0.5 * power, 2400, 1.4);
        this.voice(180, t, 0.05, 0.3 * power, this.fx, 'sine', 0.002);
        break;
      case 'drop': {
        const o = this.voice(620, t, 0.22, 0.2 * power, this.fx, 'sine', 0.004);
        o.frequency.exponentialRampToValueAtTime(1450, t + 0.09);
        break;
      }
    }
  }

  /** Голограмма звенит от касания: чем выше коснулись, тем выше нота. */
  note(h: number, loud = 1) {
    const c = this.c;
    if (!c || !this.on || c.state !== 'running') return;
    if (c.currentTime - this.rang < 0.045) return;
    this.rang = c.currentTime;
    const steps = [62, 64, 67, 69, 72, 74, 76, 79, 81],
      n = steps[Math.max(0, Math.min(8, Math.floor((h / 1.85) * 9)))]!,
      t = c.currentTime + 0.004;
    this.voice(hz(n), t, 1.5, 0.11 * loud, this.fx, 'sine', 0.004);
    this.voice(hz(n) * 2.756, t, 0.5, 0.035 * loud, this.fx, 'sine', 0.002);
    this.voice(hz(n) * 5.4, t, 0.18, 0.016 * loud, this.fx, 'sine', 0.001);
    this.hiss(t, 0.5, 0.03 * loud, 7000, 1.5);
  }
  private rang = 0;

  /** Цепочка: удар шаров, картон, домино, качение по рельсам, рубильник. */
  chain(name: 'clack' | 'card' | 'domino' | 'whir' | 'switch' | 'lamp' | 'chord', power = 1, k = 0) {
    const c = this.c;
    if (!c || !this.on || c.state !== 'running') return;
    const t = c.currentTime + 0.004;
    if (name === 'lamp') this.play('lamp', power);
    if (name === 'clack') {
      this.hiss(t, 0.012, 0.5 * power, 3800, 3);
      this.voice(1250, t, 0.08, 0.18 * power, this.fx, 'triangle', 0.001);
      this.voice(1870, t, 0.05, 0.07 * power, this.fx, 'sine', 0.001);
    }
    if (name === 'card') this.hiss(t, 0.06, 0.2, 900, 1.2);
    if (name === 'domino') {
      this.voice(520 * 0.82 ** k, t, 0.1 + 0.02 * k, 0.16 + 0.05 * k, this.fx, 'triangle', 0.001);
      this.hiss(t, 0.04, 0.2, 1800 * 0.85 ** k, 2);
    }
    if (name === 'whir') this.hiss(t, 0.24, 0.07 * power, 700 + Math.min(800, k * 190), 2.2);
    if (name === 'switch') {
      this.play('thud', 0.9);
      this.hiss(t, 0.05, 0.5, 2600, 3);
      this.voice(95, t, 0.9, 0.09, this.fx, 'sawtooth', 0.02);
    }
    if (name === 'chord') [57, 64, 69, 76].forEach((n, i) => this.voice(hz(n), t + i * 0.09, 1.8, 0.07, this.fx, 'sine', 0.012));
  }

  /** Деталь села на место: чем выше, тем выше нота. */
  seat(y: number) {
    const c = this.c;
    if (!c || !this.on || c.state !== 'running' || c.currentTime - this.sat < 0.028) return;
    this.sat = c.currentTime;
    const steps = [62, 64, 67, 69, 72, 74, 76, 79, 81];
    this.voice(hz(steps[Math.max(0, Math.min(8, Math.floor((y / 2.1) * 9)))]!), c.currentTime + 0.004, 0.14, 0.035, this.fx, 'triangle', 0.002);
    this.hiss(c.currentTime + 0.004, 0.012, 0.07, 3200, 2);
  }
  private sat = 0;

  /** Вода в ванночке плещется тем громче, чем сильнее её качают. На белом свету музыка выныривает. */
  pool(energy: number, white: boolean) {
    const c = this.c;
    if (!c || !this.on || c.state !== 'running') return;
    if (!this.wet) {
      const n = c.createBufferSource(),
        f = c.createBiquadFilter();
      this.wet = c.createGain();
      this.wet.gain.value = 0;
      n.buffer = this.noise;
      n.loop = true;
      f.type = 'bandpass';
      f.frequency.value = 520;
      f.Q.value = 0.7;
      n.connect(f).connect(this.wet).connect(this.fx);
      n.start();
    }
    this.wet.gain.setTargetAtTime(Math.min(0.09, energy * 1.4), c.currentTime, 0.09);
    if (white === this.dry) return;
    this.dry = white;
    if (this.place === 'faq') this.music.frequency.setTargetAtTime(white ? 1100 : 260, c.currentTime, 0.12);
  }
  private wet: GainNode | null = null;
  private dry = false;

  /** Какая сейчас доля музыки, дробное число. Без звука null. */
  beats() {
    if (this.on && this.tape?.on) return this.tape.beat;
    return this.on && this.c?.state === 'running' ? (this.c.currentTime - this.next) / (60 / 76) + this.bar * 4 : null;
  }

  /** Громкость прямо сейчас, 0..1: ею дышат канавки пластинки и полоски в шапке. */
  level() {
    if (!this.on || !this.c) return 0;
    this.meter.getByteFrequencyData(this.data);
    let s = 0;
    for (let i = 1; i < 24; i++) s += this.data[i]!;
    return Math.min(1, s / 23 / 170);
  }
}
