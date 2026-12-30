import type { Theme } from '@/domain/script';
import type { Film, FilmShot } from './frame';
import { BEAT, random } from './kit';
import { burstTimes, HITS, scanTimes } from './moves';
import { type Mixer, mixer } from './synth';

/**
 * Звук ролика: біт у вигляді ролика, а поверх удари, писки й дзвони рівно в ті миті, коли щось
 * стається в кадрі. Під словами диктора все це тихішає вже під час збірки.
 */

const note = (steps: number) => 440 * 2 ** (steps / 12);
/** Мінорний лад: звучить напружено, але не сумно. */
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29];

const MUSIC: Record<
  Theme,
  { bass: number[]; wave: 'saw' | 'square'; lead: number[] | null; toms: boolean; bright: number }
> = {
  scanner: { bass: [-36, -36, -33, -38], wave: 'saw', lead: null, toms: false, bright: 1100 },
  arcade: {
    bass: [-33, -36, -40, -38],
    wave: 'square',
    lead: [0, 7, 12, 15],
    toms: false,
    bright: 1700,
  },
  field: { bass: [-38, -38, -36, -41], wave: 'saw', lead: null, toms: true, bright: 700 },
  clean: {
    bass: [-36, -40, -33, -38],
    wave: 'saw',
    lead: [0, 3, 7, 10],
    toms: false,
    bright: 2200,
  },
};

const kick = ({ tone, noise }: Mixer, at: number, level = 0.85) => {
  tone(at, { from: 155, to: 44, bend: 0.11, decay: 0.3, level, room: 0.02 });
  noise(at, { kind: 'high', from: 2600, decay: 0.014, level: level * 0.2, room: 0 });
};
const clap = ({ noise }: Mixer, at: number, level = 0.3) => {
  for (const late of [0, 0.011, 0.022]) noise(at + late, { from: 1700, decay: 0.03, level });
  noise(at + 0.03, { from: 1500, decay: 0.18, level: level * 1.3, room: 0.3 });
};
const boom = ({ tone, noise }: Mixer, at: number, level = 1) => {
  tone(at, { from: 125, to: 31, bend: 0.35, decay: 1.1, level, room: 0.1 });
  noise(at, { kind: 'low', from: 4200, to: 180, decay: 0.7, level: level * 0.5, room: 0.4 });
};
const whoosh = ({ noise }: Mixer, at: number, long: number, level = 0.4) =>
  noise(at, {
    ...{ from: 320, peak: 3000, to: 700, width: 0.9 },
    ...{ attack: long * 0.7, decay: long * 0.5, level, room: 0.3 },
  });
const bell = ({ tone }: Mixer, at: number, from: number, level = 0.2) => {
  for (const [times, share, long] of [
    [1, 1, 1],
    [2.01, 0.5, 0.7],
    [2.98, 0.28, 0.5],
    [5.4, 0.12, 0.25],
  ] as const) {
    tone(at, { from: from * times, decay: 1.1 * long, level: level * share, room: 0.45 });
  }
};
const beep = ({ tone }: Mixer, at: number, from: number, level = 0.12) =>
  tone(at, { wave: 'square', from, attack: 0.004, decay: 0.09, level, low: [4200, 2400] });

/** Скільки музики чути: під загадку й під чужий звук вона тихішає. */
function musicLevel(film: Film): (time: number) => number {
  const quiet: [number, number, number][] = [];
  let start = 0;
  for (const { content, seconds, textAt } of film.shots) {
    if (content.kind === 'footage') quiet.push([start, start + seconds, 0.5]);
    if (content.kind === 'motion' && content.motion === 'guess') {
      quiet.push([start, start + (HITS.guess(seconds, textAt) ?? 0) - 0.02, 0.45]);
    }
    start += seconds;
  }
  return (time) => quiet.find(([from, to]) => time >= from && time < to)?.[2] ?? 1;
}

function groove(mix: Mixer, film: Film, seconds: number) {
  const { bass, wave, lead, toms, bright } = MUSIC[film.theme];
  const { tone, noise } = mix;
  const level = musicLevel(film);
  const lastShot = seconds - (film.shots.at(-1)?.seconds ?? 0);
  const roll = random(21);
  for (let step = 0; step * (BEAT / 4) < seconds - 0.4; step++) {
    const at = step * (BEAT / 4);
    const [quarter, beat] = [step % 4, Math.floor(step / 4)];
    const loud = level(at) * (at >= lastShot ? 0.7 : 1);
    const root = bass[Math.floor(beat / 4) % bass.length] ?? 0;
    if (quarter === 0) {
      kick(mix, at, 0.8 * Math.max(loud, 0.6));
      if (beat % 2 === 1) clap(mix, at, 0.24 * loud);
    }
    if (toms && (step % 16 === 6 || step % 16 === 11 || step % 16 === 14)) {
      const from = [170, 140, 110][step % 3] ?? 140;
      tone(at, { from, to: from * 0.6, decay: 0.26, level: 0.4 * loud, room: 0.25 });
    }
    noise(at, {
      ...{ kind: 'high', from: quarter === 2 ? 7000 : 9000, room: 0.04, pan: roll() * 0.4 - 0.2 },
      ...{ decay: quarter === 2 ? 0.09 : 0.03, level: (quarter === 2 ? 0.1 : 0.045) * loud },
    });
    // Бас мовчить на ударі барабана: так обидва звучать щільніше.
    if (quarter !== 0) {
      const from = note(root + (quarter === 3 ? 12 : 0));
      tone(at, { wave, from, decay: 0.13, level: 0.3 * loud, low: [bright, 160], room: 0.02 });
      tone(at, { from, decay: 0.13, level: 0.24 * loud, room: 0 });
    }
    if (lead) {
      const from = note(root + 24 + (lead[step % lead.length] ?? 0));
      const pan = quarter / 4 - 0.35;
      tone(at, { wave: 'square', from, decay: 0.1, level: 0.055 * loud, low: [3600, 900], pan });
    }
  }
}

/** Звуки того, що стається в кадрі. */
function effects(mix: Mixer, film: Film) {
  let start = 0;
  for (const [index, shot] of film.shots.entries()) {
    const { content, seconds, textAt, lines, isPrice } = shot;
    if (index > 0) {
      whoosh(mix, start - 0.22, 0.32, 0.34);
      boom(mix, start, 0.34);
    }
    for (const line of lines.keys()) {
      const at = start + textAt + line * 0.13;
      mix.tone(at, {
        wave: 'triangle',
        from: 1500 - line * 240,
        to: 620,
        decay: 0.05,
        level: 0.16,
      });
    }
    if (content.kind === 'motion') motionSounds(mix, content, start, shot);
    if (isPrice) {
      boom(mix, start + 0.35, 1);
      for (const [at, step] of [0, 7, 12, 16].entries()) {
        bell(mix, start + 0.38 + at * 0.05, note(step + 12), 0.12);
      }
    }
    start += seconds;
  }
}

type MotionShot = Extract<FilmShot['content'], { kind: 'motion' }>;

function motionSounds(
  mix: Mixer,
  { motion, photos }: MotionShot,
  start: number,
  { seconds, textAt }: FilmShot,
) {
  const hit = HITS[motion](seconds, textAt) ?? 0;
  const others = photos.length - 1;
  if (motion === 'drop') {
    whoosh(mix, start, 0.26, 0.4);
    boom(mix, start + hit, 1);
  }
  if (motion === 'zoom') {
    for (const stop of [1, 2]) {
      whoosh(mix, start + (seconds / 3) * stop - 0.08, 0.24, 0.42);
      kick(mix, start + (seconds / 3) * stop + 0.1, 0.7);
    }
  }
  if (motion === 'scan') {
    const long = seconds * 0.6;
    mix.tone(start + 0.1, {
      ...{ wave: 'saw', from: 95, to: 380, bend: long, attack: long * 0.8, decay: long * 0.3 },
      ...{ level: 0.13, low: [500, 3200], room: 0.3 },
    });
    for (const [index, at] of scanTimes(others, seconds).entries()) {
      beep(mix, start + at, note((SCALE[index] ?? 0) + 14), 0.15);
    }
  }
  if (motion === 'guess') {
    // Цокання частішає, що ближче відповідь.
    for (let at = 0; at < hit - 0.05; at += at < hit * 0.55 ? 0.25 : 0.125) {
      const from = at > hit * 0.65 ? 2300 : 1800;
      mix.tone(start + at, { wave: 'triangle', from, to: from * 0.5, decay: 0.035, level: 0.3 });
    }
    whoosh(mix, start + hit - 0.3, 0.42, 0.4);
    boom(mix, start + hit, 0.7);
    clap(mix, start + hit, 0.3);
    for (const [at, step] of [0, 4, 7, 12].entries()) {
      bell(mix, start + hit + at * 0.055, note(step + 12), 0.15);
    }
  }
  if (motion === 'swap') {
    whoosh(mix, start + hit - 0.24, 0.36, 0.45);
    boom(mix, start + hit, 0.8);
    clap(mix, start + hit, 0.36);
  }
  if (motion === 'burst') {
    for (const [index, at] of burstTimes(others, seconds).entries()) {
      const from = note((SCALE[index % SCALE.length] ?? 0) + 3);
      mix.tone(start + at + 0.16, { wave: 'triangle', from, decay: 0.34, level: 0.24, room: 0.4 });
      mix.noise(start + at, {
        from: 900,
        peak: 2600,
        to: 1500,
        attack: 0.08,
        decay: 0.06,
        level: 0.16,
      });
    }
  }
}

/** WAV на весь ролик. */
export function soundtrack(film: Film, seconds: number): Buffer {
  const mix = mixer(seconds);
  groove(mix, film, seconds);
  effects(mix, film);
  return mix.finish();
}
