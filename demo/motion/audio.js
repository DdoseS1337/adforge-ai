// Усі звуки синтезовано кодом: чужих записів і музики тут немає.
import { random } from './engine.js';
export function kit(ctx) {
  const rate = ctx.sampleRate;
  const roll = random(7);
  const master = ctx.createGain();
  master.gain.value = 0.7;
  const squeeze = ctx.createDynamicsCompressor();
  squeeze.threshold.value = -14;
  squeeze.ratio.value = 5;
  squeeze.attack.value = 0.004;
  squeeze.release.value = 0.16;
  master.connect(squeeze).connect(ctx.destination);
  const tail = ctx.createBuffer(2, rate * 1.8, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = tail.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (roll() * 2 - 1) * (1 - i / d.length) ** 3.2;
  }
  const hall = ctx.createConvolver();
  hall.buffer = tail;
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  hall.connect(wet).connect(master);
  const white = ctx.createBuffer(1, rate * 4, rate);
  {
    const d = white.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = roll() * 2 - 1;
  }
  const send = (node, { room = 0.15, pan = 0 } = {}) => {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    p.connect(master);
    if (room) {
      const g = ctx.createGain();
      g.gain.value = room;
      p.connect(g).connect(hall);
    }
  };
  const shape = (t, a, v, d) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    return g;
  };
  const tone = (
    t,
    { type = 'sine', f = 440, f2 = f, bend, d = 0.2, a = 0.002, v = 0.3, low, ...rest } = {},
  ) => {
    if (t < 0) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + (bend ?? a + d));
    const g = shape(t, a, v, d);
    if (low) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(low[0], t);
      lp.frequency.exponentialRampToValueAtTime(low[1], t + a + d);
      lp.Q.value = low[2] ?? 1;
      o.connect(lp).connect(g);
    } else o.connect(g);
    send(g, rest);
    o.start(t);
    o.stop(t + a + d + 0.05);
  };
  const hiss = (
    t,
    { type = 'bandpass', f = 1000, mid, f2 = f, q = 1, d = 0.2, a = 0.002, v = 0.3, ...rest } = {},
  ) => {
    if (t < 0) return;
    const s = ctx.createBufferSource();
    s.buffer = white;
    s.loop = true;
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, t);
    if (mid) b.frequency.exponentialRampToValueAtTime(mid, t + a);
    b.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    const g = shape(t, a, v, d);
    s.connect(b).connect(g);
    send(g, rest);
    s.start(t, roll() * 2);
    s.stop(t + a + d + 0.05);
  };
  const kick = (t, v = 0.9) => {
    tone(t, { f: 150, f2: 44, bend: 0.12, d: 0.28, v, room: 0.02 });
    hiss(t, { type: 'highpass', f: 2500, d: 0.012, v: v * 0.25, room: 0 });
  };
  const hat = (t, v = 0.12, d = 0.04) =>
    hiss(t, { type: 'highpass', f: 8200, d, v, room: 0.05, pan: 0.2 });
  const clap = (t, v = 0.35) => {
    for (const o of [0, 0.011, 0.023]) hiss(t + o, { f: 1700, q: 0.8, d: 0.03, v: v * 0.6 });
    hiss(t + 0.03, { f: 1500, q: 0.7, d: 0.16, v });
  };
  const boom = (t, v = 1) => {
    tone(t, { f: 120, f2: 30, bend: 0.35, d: 1.1, v, room: 0.1 });
    hiss(t, { type: 'lowpass', f: 4200, f2: 180, d: 0.75, v: v * 0.55, room: 0.5 });
  };
  const whoosh = (t, d = 0.5, { v = 0.35, from = 300, to = 2600, end = 500, pan = 0 } = {}) =>
    hiss(t, { f: from, mid: to, f2: end, q: 0.9, a: d * 0.55, d: d * 0.45, v, room: 0.3, pan });
  const tick = (t, { f = 1900, v = 0.22 } = {}) => {
    tone(t, { type: 'triangle', f, f2: f * 0.55, d: 0.028, v, room: 0.06 });
    hiss(t, { f: 4200, q: 1.4, d: 0.014, v: v * 0.8, room: 0.04 });
  };
  const bell = (t, f = 1046, { v = 0.22, d = 1.1, pan = 0 } = {}) => {
    for (const [m, g, k] of [
      [1, 1, 1],
      [2.01, 0.5, 0.7],
      [2.98, 0.28, 0.5],
      [5.4, 0.12, 0.25],
    ])
      tone(t, { f: f * m, d: d * k, v: v * g, room: 0.5, pan });
  };
  const beep = (t, { f = 1400, d = 0.07, v = 0.16 } = {}) => {
    tone(t, { type: 'square', f, d, v: v * 0.5, a: 0.004, low: [3800, 2600], room: 0.12 });
    tone(t, { f, d, v, a: 0.004, room: 0.12 });
  };
  const riser = (t, d, v = 0.25) => {
    hiss(t, { type: 'highpass', f: 500, f2: 7000, a: d * 0.96, d: 0.05, v, room: 0.25 });
    tone(t, {
      type: 'sawtooth',
      f: 90,
      f2: 520,
      bend: d,
      a: d * 0.96,
      d: 0.05,
      v: v * 0.5,
      low: [300, 3200],
      room: 0.2,
    });
  };
  const stab = (t, notes, { v = 0.16, d = 0.5, bright = 3400 } = {}) => {
    notes.forEach((f, i) => {
      for (const m of [0.996, 1.004])
        tone(t, {
          type: 'sawtooth',
          f: f * m,
          d,
          v: v / Math.sqrt(notes.length),
          low: [bright, 260, 2],
          room: 0.35,
          pan: (i / (notes.length - 1 || 1) - 0.5) * 0.7,
        });
    });
  };
  const bass = (t, f, d = 0.2, v = 0.4) => {
    tone(t, { type: 'sawtooth', f, d, v: v * 0.5, low: [900, 140, 3], room: 0 });
    tone(t, { f, d, v, room: 0 });
  };
  const hum = (t, d, { f = 55, v = 0.1 } = {}) => {
    for (const m of [1, 1.005, 2.01])
      tone(t, {
        type: 'sawtooth',
        f: f * m,
        a: d * 0.3,
        d: d * 0.7,
        v: v / 3,
        low: [260, 200, 1],
        room: 0.2,
      });
  };
  return {
    tone,
    hiss,
    kick,
    hat,
    clap,
    boom,
    whoosh,
    tick,
    bell,
    beep,
    riser,
    stab,
    bass,
    hum,
    master,
  };
}
export function wav(buffer) {
  const n = buffer.length,
    ch = buffer.numberOfChannels,
    out = new DataView(new ArrayBuffer(44 + n * ch * 4));
  const put = (at, s) => {
    for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i));
  };
  put(0, 'RIFF');
  out.setUint32(4, 36 + n * ch * 4, true);
  put(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 3, true);
  out.setUint16(22, ch, true);
  out.setUint32(24, buffer.sampleRate, true);
  out.setUint32(28, buffer.sampleRate * ch * 4, true);
  out.setUint16(32, ch * 4, true);
  out.setUint16(34, 32, true);
  put(36, 'data');
  out.setUint32(40, n * ch * 4, true);
  const data = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  for (let i = 0, p = 44; i < n; i++)
    for (let c = 0; c < ch; c++, p += 4) out.setFloat32(p, data[c][i], true);
  return out.buffer;
}
