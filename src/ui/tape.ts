import { LOOP, PARTS, plays, SCORE, type Hit, type Part } from '../world/groove.ts';

const RATE = 24000,
  hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Проигрыватель внутри звукового потока: читает четыре партии с места p на скорости v, назад тоже. */
const HEAD = /* js */ `registerProcessor('tape', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['p', 'v', 'hand', 'g0', 'g1', 'g2', 'g3'].map((name) => ({ name, defaultValue: 0, automationRate: 'k-rate' })); }
  constructor() { super(); this.b = [null, null, null, null]; this.n = 0; this.at = 0; this.v = 0; this.g = [0, 0, 0, 0]; this.cut = 1; this.jump = false; this.port.onmessage = (e) => { this.b[e.data.i] = e.data.part; this.n = e.data.part.length; }; }
  process(_, out, q) {
    const o = out[0][0], n = this.n; if (!n) return true;
    const k = ${RATE} / sampleRate, want = q.p[0] * ${RATE}, hand = q.hand[0], v0 = q.v[0]; let err = want - this.at; err -= Math.round(err / n) * n;
    // под рукой звук держится за палец, сам по себе идёт ровно и догоняет незаметно
    if (Math.abs(err) > ${RATE} * (hand > 0 ? 1.6 : .22)) this.jump = true;
    const lim = hand > 0 ? 8 : .004, v = v0 + Math.max(-lim, Math.min(lim, (err / ${RATE}) * (hand > 0 ? 9 : 2)));
    for (let i = 0; i < o.length; i++) {
      this.v += (v - this.v) * .004;
      if (this.jump) { this.cut -= .004; if (this.cut <= 0) { this.at = ((want % n) + n) % n; this.jump = false; this.cut = 0; } } else if (this.cut < 1) this.cut = Math.min(1, this.cut + .004);
      this.at += this.v * k; if (this.at >= n) this.at -= n; if (this.at < 0) this.at += n;
      const a = Math.floor(this.at), f = this.at - a, b = a + 1 >= n ? 0 : a + 1; let s = 0;
      for (let c = 0; c < 4; c++) { this.g[c] += (q['g' + c][0] - this.g[c]) * .0002; const x = this.b[c]; if (x) s += (x[a] + (x[b] - x[a]) * f) * this.g[c]; }
      // игла отдаёт скорость: медленно ведут, тихо звучит
      o[i] = s * this.cut * Math.min(1, Math.sqrt(Math.abs(this.v) * 1.15));
    }
    return true;
  }
});`;

/** Одна партия на четырнадцать секунд. Хвосты нот заворачиваются в начало, шва нет. */
const render = async (part: Part, noise: Float32Array<ArrayBuffer>) => {
  const n = Math.round(LOOP * RATE),
    c = new OfflineAudioContext(1, n + RATE * 3, RATE),
    air = c.createBuffer(1, noise.length, RATE);
  air.copyToChannel(noise, 0);
  const tone = (f: number, t: number, len: number, gain: number, kind: OscillatorType, attack: number) => {
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = kind;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + len + 0.05);
    return o;
  };
  const hiss = (h: Hit, freq: number, q: number, type: BiquadFilterType) => {
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = air;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(h.gain, h.at);
    g.gain.exponentialRampToValueAtTime(0.0001, h.at + h.len);
    s.connect(f).connect(g).connect(c.destination);
    s.start(h.at, (h.at * 0.37) % 1);
    s.stop(h.at + h.len + 0.05);
  };
  for (const h of SCORE) {
    if (h.part !== part) continue;
    if (h.what === 'kick') {
      const f = tone(120, h.at, h.len, h.gain, 'sine', 0.01).frequency;
      f.setValueAtTime(120, h.at);
      f.exponentialRampToValueAtTime(42, h.at + 0.12);
      continue;
    }
    if (h.what === 'brush') hiss(h, 1900, 0.7, 'bandpass');
    else if (h.what === 'hat') hiss(h, 8200, 0.8, 'highpass');
    else if (part === 'bass') tone(hz(h.n), h.at, h.len, h.gain, 'triangle', 0.02);
    else {
      tone(hz(h.n), h.at, h.len, h.gain, 'sine', 0.012);
      tone(hz(h.n) * 2.003, h.at, h.len * 0.32, h.gain * 0.35, 'triangle', 0.006);
    }
  }
  const all = (await c.startRendering()).getChannelData(0),
    loop = all.slice(0, n);
  for (let i = n; i < all.length; i++) loop[i - n]! += all[i]!;
  return loop;
};

/** Музыка, которую крутит рука: место, скорость и громкость партий приходят от самой пластинки. */
export class Tape {
  ready = false;
  /** звучит сейчас вместо обычной музыки */
  on = false;
  beat = 0;
  private readonly c: AudioContext;
  private readonly noise: AudioBuffer;
  private readonly gain: GainNode;
  private node: AudioWorkletNode | null = null;
  private asked = false;
  private readonly q: AudioParam[] = [];

  constructor(c: AudioContext, to: AudioNode, noise: AudioBuffer) {
    this.c = c;
    this.noise = noise;
    this.gain = c.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(to);
  }

  /** Считается один раз, по партии, чтобы сцена не дёрнулась. Не вышло, и играет обычная музыка. */
  async load() {
    if (this.asked || !this.c.audioWorklet) return;
    this.asked = true;
    const url = URL.createObjectURL(new Blob([HEAD], { type: 'text/javascript' }));
    try {
      await this.c.audioWorklet.addModule(url);
      const node = new AudioWorkletNode(this.c, 'tape', { numberOfInputs: 0, outputChannelCount: [1] }),
        air = this.noise.getChannelData(0).slice(0, RATE * 2);
      for (const [i, part] of PARTS.entries()) {
        const loop = await render(part, air);
        node.port.postMessage({ i, part: loop }, [loop.buffer]);
        await new Promise((done) => setTimeout(done, 160));
      }
      for (const n of ['p', 'v', 'hand', 'g0', 'g1', 'g2', 'g3']) this.q.push(node.parameters.get(n)!);
      node.connect(this.gain);
      this.node = node;
      this.ready = true;
    } catch {
      this.node = null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Раз в кадр. pos это обороты записи, rate скорость: 1 обычная, минус назад. */
  follow(near: boolean, pos: number, rate: number, track: number, held: boolean) {
    if (!this.node) return;
    if (near !== this.on) {
      this.on = near;
      this.gain.gain.setTargetAtTime(near ? 1 : 0, this.c.currentTime, near ? 0.05 : 0.12);
    }
    if (!near) return;
    this.beat = pos * 2;
    const [p, v, hand, ...g] = this.q;
    p!.value = (pos * (LOOP / 8)) % LOOP;
    v!.value = rate;
    hand!.value = held ? 1 : 0;
    // пока игла в воздухе, скорость ноль, и партии молчат сами
    for (let i = 0; i < 4; i++) g[i]!.value = rate !== 0 && plays(track, PARTS[i]!) ? 1 : 0;
  }
}
