/** Запись на пластинке: чистый счёт без звука и без three. Оборот это ровно две доли, дорожка это восемь оборотов. */
export const BEAT = 0.9;
/** оборотов в одной дорожке */
export const TURNS = 8;
/** секунд в одной дорожке: столько же длится петля музыки */
export const LOOP = BEAT * 2 * TURNS;
/** дорожки снаружи внутрь, радиусы в метрах */
export const BAND: readonly (readonly [out: number, inn: number])[] = [
  [0.1456, 0.123],
  [0.1202, 0.0976],
  [0.0948, 0.0722],
];
export const CHORDS = [
  [50, 57, 60, 64, 69], // Dm9
  [43, 55, 59, 62, 69], // G13
  [48, 55, 59, 64, 67], // Cmaj7
  [45, 55, 60, 64, 71], // Am9
] as const;

/** Кто играет: ритм и бас слышно всегда, клавиши входят со второй дорожки, мелодия с третьей. */
export type Part = 'drum' | 'bass' | 'keys' | 'song';
export const PARTS: readonly Part[] = ['drum', 'bass', 'keys', 'song'];
export const plays = (track: number, p: Part) => (p === 'keys' ? track > 0 : p === 'song' ? track > 1 : true);

export interface Hit {
  part: Part;
  what: 'kick' | 'brush' | 'hat' | 'tone';
  /** секунда от начала петли */
  at: number;
  /** нота, у ударных 0 */
  n: number;
  /** сколько звучит и как громко */
  len: number;
  gain: number;
}

const SONG = [0, 2, 4, 3, 1, 4, 2, 3] as const;
/** Партитура четырёх тактов. По ней играет музыка, прорезаны канавки и дышит бюст. */
export const SCORE: readonly Hit[] = CHORDS.flatMap((ch, bar) => {
  const t = bar * 4 * BEAT,
    out: Hit[] = [];
  for (const b of [0, 2.5]) out.push({ part: 'drum', what: 'kick', at: t + b * BEAT, n: 0, len: 0.28, gain: b ? 0.24 : 0.36 });
  for (const b of [1, 3]) out.push({ part: 'drum', what: 'brush', at: t + b * BEAT, n: 0, len: 0.13, gain: 0.11 });
  for (let i = 0; i < 8; i++) out.push({ part: 'drum', what: 'hat', at: t + i * 0.5 * BEAT + (i % 2 ? 0.03 : 0), n: 0, len: 0.05, gain: i % 2 ? 0.05 : 0.028 });
  for (const [b, n, len, gain] of [
    [0, ch[0] - 12, 1.1, 0.24],
    [1.5, ch[0] - 12, 0.6, 0.14],
    [3, ch[2] - 12, 0.7, 0.12],
  ] as const)
    out.push({ part: 'bass', what: 'tone', at: t + b * BEAT, n, len, gain });
  ch.slice(1).forEach((n, i) => {
    out.push({ part: 'keys', what: 'tone', at: t + i * 0.018, n, len: 2.6, gain: 0.075 });
    out.push({ part: 'keys', what: 'tone', at: t + 2.5 * BEAT + i * 0.018, n, len: 2.6, gain: 0.045 });
  });
  if (bar % 2) for (let i = 0; i < 3; i++) out.push({ part: 'song', what: 'tone', at: t + (1 + i * 0.75) * BEAT, n: ch[SONG[(bar + i) % 8]! % 5]! + 12, len: 1.4, gain: 0.05 });
  return out;
});

const FALL: Record<Hit['what'], [tau: number, k: number]> = { kick: [0.12, 1], brush: [0.09, 0.6], hat: [0.03, 0.16], tone: [0.5, 0.42] };
export const STEPS = 256;
/** Громкость записи по всей пластинке: 24 оборота по 256 точек, 0..1. */
export const loudness = (() => {
  const n = TURNS * STEPS,
    all = new Float32Array(BAND.length * n);
  for (let k = 0; k < BAND.length; k++)
    for (const h of SCORE) {
      if (!plays(k, h.part)) continue;
      const [tau, w] = FALL[h.what],
        amp = h.what === 'tone' ? (w * h.gain * (h.part === 'song' ? 9 : h.part === 'keys' ? 3 : 4.5)) / 1 : w * (h.what === 'kick' ? h.gain / 0.36 : 1);
      // хвост ноты заворачивается в начало петли: шва нет
      for (let i = 0; i < n; i++) {
        const dt = ((((i / n) * LOOP - h.at) % LOOP) + LOOP) % LOOP;
        if (dt < tau * 7) all[k * n + i]! += amp * Math.min(1, dt / 0.006) * Math.exp(-dt / tau);
      }
    }
  for (let i = 0; i < all.length; i++) all[i] = 1 - Math.exp(-1.25 * all[i]!);
  return all;
})();

/** Громкость там, где сейчас игла: turns это сыгранные обороты, 0..24. */
export const loud = (turns: number) => {
  const n = loudness.length,
    x = (((turns * STEPS) % n) + n) % n,
    i = Math.floor(x),
    f = x - i;
  return loudness[i]! * (1 - f) + loudness[(i + 1) % n]! * f;
};
/** Доля музыки там, где игла. */
export const beats = (turns: number) => turns * 2;
/** Радиус канавки в метрах на обороте turns. */
export const radius = (turns: number) => {
  const k = Math.min(BAND.length - 1, Math.max(0, Math.floor(turns / TURNS))),
    [a, b] = BAND[k]!;
  return a + (b - a) * Math.min(1, Math.max(0, turns / TURNS - k));
};
