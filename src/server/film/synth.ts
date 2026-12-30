import { clamp, random } from './kit';

/** Невеликий синтезатор: усі звуки ролика рахує код, тож чужих записів і музики в ньому немає. */

export const RATE = 48_000;

type Place = { level?: number; pan?: number; room?: number };
type Shape = Place & { attack?: number; decay?: number };
export type Tone = Shape & {
  wave?: 'sine' | 'saw' | 'square' | 'triangle';
  /** Висота в герцах на початку й наприкінці. */
  from: number;
  to?: number;
  /** За скільки секунд висота доходить до кінцевої. */
  bend?: number;
  /** Фільтр, який зрізає верх: звідки й куди він рухається. */
  low?: [number, number];
};
export type Noise = Shape & {
  kind?: 'band' | 'high' | 'low';
  from: number;
  /** Найвища точка на піку гучності. Без неї звук рухається рівно. */
  peak?: number;
  to?: number;
  /** Ширина смуги: що менше, то вужча. */
  width?: number;
};

const WAVES: Record<NonNullable<Tone['wave']>, (phase: number) => number> = {
  sine: (phase) => Math.sin(phase * Math.PI * 2),
  saw: (phase) => phase * 2 - 1,
  square: (phase) => (phase < 0.5 ? 0.8 : -0.8),
  triangle: (phase) => 1 - 4 * Math.abs(phase - 0.5),
};

/** Фільтр, частоту якого можна рухати на ходу. */
function filter() {
  let [one, two] = [0, 0];
  let [a, b, c] = [0, 0, 0];
  return {
    tune(frequency: number, damping: number) {
      const g = Math.tan((Math.PI * clamp(frequency, 20, RATE * 0.45)) / RATE);
      a = 1 / (1 + g * (g + damping));
      b = g * a;
      c = g * b;
    },
    pass(input: number, damping: number) {
      const rest = input - two;
      const band = a * one + b * rest;
      const low = two + b * one + c * rest;
      one = 2 * band - one;
      two = 2 * low - two;
      return { low, band, high: input - damping * band - low };
    },
  };
}

/** Як часто перераховуємо фільтр і висоту: частіше на слух не відрізнити. */
const STEP = 24;

export function mixer(seconds: number) {
  const length = Math.ceil(seconds * RATE);
  const [left, right, wet] = [0, 0, 0].map(() => new Float32Array(length)) as [
    Float32Array,
    Float32Array,
    Float32Array,
  ];
  const roll = random(7);

  /** Веде один звук від початку до кінця: гучність росте attack секунд і згасає за decay. */
  function play(
    at: number,
    { level = 0.3, pan = 0, room = 0.12, attack = 0.002, decay = 0.2 }: Shape,
    next: (index: number, time: number) => number,
  ) {
    const start = Math.round(at * RATE);
    const total = Math.round((attack + decay) * RATE);
    const [toLeft, toRight] = [Math.min(1, 1 - pan), Math.min(1, 1 + pan)];
    for (let i = Math.max(0, -start); i < total && start + i < length; i++) {
      const time = i / RATE;
      const loud = time < attack ? time / attack : Math.exp((-6.9 * (time - attack)) / decay);
      const value = next(i, time) * loud * level;
      left[start + i] = (left[start + i] ?? 0) + value * toLeft;
      right[start + i] = (right[start + i] ?? 0) + value * toRight;
      wet[start + i] = (wet[start + i] ?? 0) + value * room;
    }
  }

  function tone(at: number, sound: Tone) {
    const { wave = 'sine', from, to = from, attack = 0.002, decay = 0.2, low } = sound;
    const bend = sound.bend ?? attack + decay;
    const shape = WAVES[wave];
    const sweep = filter();
    let phase = 0;
    let pitch = from;
    play(at, sound, (index, time) => {
      if (index % STEP === 0) {
        pitch = from * (to / from) ** Math.min(1, time / bend);
        if (low)
          sweep.tune(low[0] * (low[1] / low[0]) ** Math.min(1, time / (attack + decay)), 0.9);
      }
      phase = (phase + pitch / RATE) % 1;
      return low ? sweep.pass(shape(phase), 0.9).low : shape(phase);
    });
  }

  function noise(at: number, sound: Noise) {
    const { kind = 'band', from, peak, to = from, width = 1, attack = 0.002, decay = 0.2 } = sound;
    const sweep = filter();
    play(at, sound, (index, time) => {
      if (index % STEP === 0) {
        const top = peak ?? from;
        const now =
          time < attack
            ? from * (top / from) ** (time / attack)
            : top * (to / top) ** Math.min(1, (time - attack) / decay);
        sweep.tune(now, width);
      }
      return sweep.pass(roll() * 2 - 1, width)[kind];
    });
  }

  return { tone, noise, finish: () => finish(left, right, wet) };
}
export type Mixer = ReturnType<typeof mixer>;

/** Затримки, з яких складається відлуння кімнати, у секундах. */
const ECHOES = [0.0297, 0.0371, 0.0411, 0.0437];

/** Додає кімнату, мʼяко стискає найгучніше й віддає WAV. */
function finish(left: Float32Array, right: Float32Array, wet: Float32Array): Buffer {
  for (const [index, delay] of ECHOES.entries()) {
    const step = Math.round(delay * RATE);
    const line = new Float32Array(step);
    const side = index % 2 ? left : right;
    const other = index % 2 ? right : left;
    let soft = 0;
    for (let i = 0; i < wet.length; i++) {
      const heard = line[i % step] ?? 0;
      soft = heard * 0.62 + soft * 0.38;
      line[i % step] = (wet[i] ?? 0) + soft * 0.8;
      side[i] = (side[i] ?? 0) + heard * 0.42;
      other[i] = (other[i] ?? 0) + heard * 0.2;
    }
  }
  let highest = 0;
  for (const channel of [left, right]) {
    for (let i = 0; i < channel.length; i++) {
      const value = Math.tanh((channel[i] ?? 0) * 1.25);
      channel[i] = value;
      highest = Math.max(highest, Math.abs(value));
    }
  }
  const gain = highest > 0 ? (0.89 / highest) * 32_767 : 0;
  const wav = Buffer.alloc(44 + left.length * 4);
  wav.write('RIFF', 0, 'latin1');
  wav.writeUInt32LE(36 + left.length * 4, 4);
  wav.write('WAVEfmt ', 8, 'latin1');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 'latin1');
  wav.writeUInt32LE(left.length * 4, 40);
  for (let i = 0; i < left.length; i++) {
    wav.writeInt16LE(Math.round((left[i] ?? 0) * gain), 44 + i * 4);
    wav.writeInt16LE(Math.round((right[i] ?? 0) * gain), 46 + i * 4);
  }
  return wav;
}
