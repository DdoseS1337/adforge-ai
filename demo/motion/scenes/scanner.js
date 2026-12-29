// «Сканер»: тепловізор шукає в темряві світло. Без зброї, прицілів і людей: лише табір і ліхтар.
import {
  clamp,
  ease,
  H,
  mix,
  picture,
  random,
  roundRect,
  span,
  THREE,
  texture,
  W,
  write,
} from '../engine.js';

const seconds = 7.4;
const LIGHT = 3.02,
  REVEAL = 3.16;
// Куди дивиться камера: момент прибуття, точка на кадрі, наближення, рамка й підпис.
const stops = [
  {
    from: 0.12,
    to: 0.38,
    x: 770,
    y: 660,
    zoom: 1.75,
    box: [430, 400],
    name: 'НАМЕТ',
    verdict: 'НЕ СВІТИТЬ',
  },
  {
    from: 0.92,
    to: 1.14,
    x: 190,
    y: 770,
    zoom: 2.3,
    box: [148, 190],
    at: [104, 752],
    name: 'КУЩ',
    verdict: 'ТЕЖ НІ',
  },
  {
    from: 1.56,
    to: 1.78,
    x: 800,
    y: 1450,
    zoom: 1.9,
    box: [430, 330],
    name: 'КАМІНЬ',
    verdict: 'ТОЧНО НІ',
  },
  {
    from: 2.16,
    to: 2.42,
    x: 540,
    y: 905,
    zoom: 1.2,
    box: [380, 850],
    at: [540, 915],
    name: 'ЛІХТАР',
    verdict: 'ЦЕ ВОНО',
  },
];
const hold = (z) => [0.5 / z, 1 - 0.5 / z];
function view(t) {
  let at = { x: 330, y: 560, zoom: 1.7 };
  for (const s of stops) {
    const k = ease.inOut(span(t, s.from, s.to));
    at = { x: mix(at.x, s.x, k), y: mix(at.y, s.y, k), zoom: mix(at.zoom, s.zoom, k) };
  }
  const k = ease.inOut(span(t, LIGHT - 0.05, LIGHT + 0.75));
  at = {
    x: mix(at.x, 540, k),
    y: mix(at.y, 960, k),
    zoom: mix(at.zoom, 1.0 + 0.055 * span(t, LIGHT + 0.5, seconds), k),
  };
  const drift = 1 - k;
  at.x += Math.sin(t * 5.1) * 5 * drift;
  at.y += Math.cos(t * 4.3) * 5 * drift;
  const [a, b] = hold(at.zoom);
  return { zoom: at.zoom, x: clamp(at.x / W, a, b), y: clamp(at.y / H, a, b) };
}
const toScreen = (v, x, y) => [
  ((x / W - v.x) * v.zoom + 0.5) * W,
  ((y / H - v.y) * v.zoom + 0.5) * H,
];
function lamp(t) {
  if (t < LIGHT) return 0;
  if (t < LIGHT + 0.045) return 0.9;
  if (t < LIGHT + 0.09) return 0.08;
  if (t < LIGHT + 0.12) return 0.7;
  if (t < REVEAL) return 0.12;
  return 0.72 + 1.0 * Math.exp(-(t - REVEAL) * 4) + 0.02 * Math.sin(t * 21) * Math.sin(t * 7.3);
}

async function build() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const base = texture(await picture('/assets/lantern-scene.jpg'));
  const mask = texture(await picture('/assets/lantern-mask.png'), { color: false });
  const uniforms = {
    base: { value: base },
    mask: { value: mask },
    centre: { value: new THREE.Vector2(0.5, 0.5) },
    zoom: { value: 1 },
    t: { value: 0 },
    reveal: { value: 0 },
    light: { value: 0 },
    glitch: { value: 0 },
    heat: { value: 0 },
  };
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 at; uniform sampler2D base, mask; uniform vec2 centre; uniform float zoom, t, reveal, light, glitch, heat;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float bright(vec3 c){ return dot(sqrt(max(c, vec3(0.))), vec3(.299,.587,.114)); }
      vec3 iron(float h){ h = clamp(h, 0., 1.); vec3 c = mix(vec3(.002,.001,.012), vec3(.045,.006,.16), smoothstep(0.,.2,h)); c = mix(c, vec3(.42,.012,.24), smoothstep(.18,.42,h)); c = mix(c, vec3(.93,.13,.02), smoothstep(.4,.62,h)); c = mix(c, vec3(1.,.55,.03), smoothstep(.6,.8,h)); return mix(c, vec3(1.25,1.15,.75), smoothstep(.82,1.,h)); }
      void main(){
        vec2 uv = vec2(centre.x, 1. - centre.y) + (at - .5) / zoom;
        float tickN = floor(t * 24.); float row = floor(at.y * 54.);
        uv.x += glitch * (hash(vec2(row, tickN)) - .5) * .2 * step(.6, hash(vec2(row + 9., tickN)));
        vec2 p = vec2(uv.x * 1080., (1. - uv.y) * 1920.);
        // Тепловізор: крупне зерно, холодне небо, гарячий ліхтар
        vec2 cell = vec2(270., 480.); vec2 q = (floor(uv * cell) + .5) / cell;
        vec3 low = texture2D(base, mix(uv, q, .8), 1.6).rgb; float l = bright(low); vec2 pq = vec2(q.x * 1080., (1. - q.y) * 1920.);
        float air = smoothstep(.72, .82, l) * step(pq.y, 640.);
        float m = texture2D(mask, q, 1.).r; float bulb = m * smoothstep(735., 765., pq.y) * (1. - smoothstep(930., 960., pq.y));
        float h = mix(l * .72 + .03, .05 + .05 * noise(pq * .01 + t), air); h = mix(h, mix(.13 + .1 * l, .5 + .16 * l, heat), m * .9); h = mix(h, mix(.13 + .1 * l, .86 + .08 * sin(t * 26.), heat), bulb);
        h += (hash(floor(uv * cell) + floor(t * 30.) * 3.1) - .5) * .06; vec3 thermal = iron(h) * (1. + bulb * heat * .45);
        thermal *= .9 + .1 * sin(gl_FragCoord.y * 1.5708);
        // Ніч, яку освітлює лише ліхтар
        vec3 B = texture2D(base, uv).rgb; float L = bright(B); float M = texture2D(mask, uv).r;
        float sky = smoothstep(.70, .80, L) * step(p.y, 640.) * (1. - M);
        float bulbN = M * smoothstep(742., 756., p.y) * (1. - smoothstep(938., 952., p.y));
        vec3 warm = vec3(1., .57, .23); vec2 d = p - vec2(540., 850.);
        float rock = smoothstep(1196., 1262., p.y); float z = mix(400., 60., rock);
        float fall = 1. / (1. + (dot(d, d) + z * z) / 72000.); float face = mix(1., .16, smoothstep(1300., 1500., p.y));
        vec3 night = B * vec3(.045, .072, .16) * 1.1;
        vec3 lit = B * warm * light * fall * 9.6 * face * (1. - M);
        float near = exp(-max(0., max(748. - p.y, p.y - 948.)) / 130.);
        lit += B * mix(warm, vec3(1.), .45) * light * M * (1. - bulbN) * (.2 + .75 * near);
        vec3 c = night + lit;
        vec2 inCell = fract(p / 4.) - .5; float s = step(.9962, hash(floor(p / 4.))) * smoothstep(.5, .1, length(inCell)) * (.35 + .65 * hash(floor(p / 4.) + 5.)) * (.65 + .35 * sin(t * 5. + hash(floor(p / 4.)) * 40.));
        vec3 dusk = mix(vec3(.006, .011, .032), vec3(.03, .045, .095), smoothstep(-40., 560., p.y)) + s * .55 * (1. - smoothstep(300., 520., p.y));
        c = mix(c, dusk + warm * light * .05 * exp(-length(d) / 340.), sky);
        c = mix(c, vec3(1., .69, .36) * light * (1.75 + 1.15 * cos(clamp(d.x / 135., -1., 1.) * 1.4)), bulbN);
        c += warm * light * .05 * exp(-length(d) / 280.);
        // Тепловий кадр згоряє від ліхтаря до країв
        float wild = clamp(reveal / 620., .12, 1.); float r = max(0., length(d * vec2(1., .82)) + ((noise(p * .008 + 3.) - .5) * 230. + (noise(p * .021 + 8.) - .5) * 90. + (noise(p * .06) - .5) * 34.) * wild);
        float gone = smoothstep(reveal, reveal - 26., r) * step(1., reveal); float edge = smoothstep(reveal - 84., reveal, r) * (1. - smoothstep(reveal, reveal + 14., r)) * step(1., reveal);
        c = mix(thermal, c, gone) + mix(vec3(1., .22, .02), vec3(1., .75, .3), edge) * edge * 1.5; gl_FragColor = vec4(c, 1.); }`,
    }),
  );
  quad.frustumCulled = false;
  scene.add(quad);
  function draw(t) {
    const v = view(t);
    uniforms.centre.value.set(v.x, v.y);
    uniforms.zoom.value = v.zoom;
    uniforms.t.value = t;
    uniforms.light.value = lamp(t);
    uniforms.heat.value = ease.out(span(t, 2.38, 2.8));
    uniforms.reveal.value =
      t < REVEAL
        ? 0
        : ease.in(span(t, REVEAL, REVEAL + 0.62)) * 1900 + 130 * span(t, REVEAL, REVEAL + 0.1);
    let g = 1 - span(t, 0.02, 0.2);
    for (const s of stops) g = Math.max(g, 0.5 * (1 - Math.abs(span(t, s.from, s.to) - 0.5) * 2));
    uniforms.glitch.value = t > LIGHT ? 0 : g;
  }

  const MONO = '"Martian Mono Variable"',
    roll = random(5);
  const dust = Array.from({ length: 34 }, () => ({
    x: 540 + (roll() - 0.5) * 900,
    y: 860 + (roll() - 0.5) * 900,
    r: 1.6 + roll() * 4.4,
    a: roll() * 7,
    s: 0.3 + roll() * 0.9,
  }));
  const ICE = '#dff6ff',
    HOT = '#ffd23f';
  function corners(c, x, y, w, h, len, wide, color) {
    c.save();
    c.strokeStyle = color;
    c.lineWidth = wide;
    c.shadowColor = color;
    c.shadowBlur = 16;
    c.lineCap = 'square';
    c.beginPath();
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const px = x + (sx * w) / 2,
        py = y + (sy * h) / 2;
      c.moveTo(px - sx * len, py);
      c.lineTo(px, py);
      c.lineTo(px, py - sy * len);
    }
    c.stroke();
    c.restore();
  }
  function tag(c, x, y, a, b, color, k) {
    c.save();
    c.globalAlpha = clamp(k * 3);
    c.font = `700 40px ${MONO}`;
    const wa = c.measureText(a).width;
    c.font = `700 40px ${MONO}`;
    const wb = c.measureText(b).width;
    const all = wa + wb + 92;
    const left = clamp(x - all / 2, 56, W - 56 - all);
    c.fillStyle = color;
    c.fillRect(left, y, wa + 44, 72);
    write(c, a, left + 22, y + 51, { font: MONO, size: 40, color: '#0b0713', align: 'left' });
    c.fillStyle = 'rgba(8,4,18,.82)';
    c.fillRect(left + wa + 44, y, (wb + 48) * ease.out(span(k, 0.25, 0.8)), 72);
    c.beginPath();
    c.rect(left + wa + 44, y, (wb + 48) * ease.out(span(k, 0.25, 0.8)), 72);
    c.clip();
    write(c, b, left + wa + 68, y + 51, { font: MONO, size: 40, color, align: 'left' });
    c.restore();
  }
  function overlay(c, t) {
    const hud = 1 - span(t, REVEAL + 0.05, REVEAL + 0.3);
    if (hud > 0) {
      c.save();
      c.globalAlpha = hud * (t > 0.05 && t < 0.2 && Math.floor(t * 40) % 2 ? 0.45 : 1);
      corners(c, W / 2, 770, 964, 1000, 70, 5, 'rgba(223,246,255,.85)');
      const found = t > stops[3].to;
      const blink = Math.floor(t * 6) % 2 === 0;
      c.save();
      c.shadowColor = 'rgba(0,0,0,.8)';
      c.shadowBlur = 18;
      write(c, found ? 'ЗНАЙДЕНО' : 'ДЕ СВІТЛО?', W / 2, 372, {
        size: 128,
        gap: 5,
        color: found ? HOT : '#ffffff',
      });
      c.restore();
      c.fillStyle = found ? HOT : blink ? '#ff4b3a' : 'rgba(255,75,58,.25)';
      c.beginPath();
      c.arc(98, 426, 11, 0, 7);
      c.fill();
      write(c, 'ПОШУК', 122, 438, { font: MONO, size: 30, weight: 500, align: 'left', color: ICE });
      write(
        c,
        `00:0${Math.floor(t)}.${String(Math.floor((t % 1) * 100)).padStart(2, '0')}`,
        984,
        438,
        { font: MONO, size: 30, weight: 500, align: 'right', color: ICE },
      );
      // Шкала температури
      const grad = c.createLinearGradient(0, 520, 0, 900);
      [
        ['#fff3c0', 0],
        ['#ffb21c', 0.2],
        ['#f2551a', 0.4],
        ['#a5127a', 0.62],
        ['#2c0d63', 0.84],
        ['#05020f', 1],
      ].forEach(([col, k]) => {
        grad.addColorStop(k, col);
      });
      c.fillStyle = grad;
      c.fillRect(992, 520, 16, 380);
      c.strokeStyle = 'rgba(223,246,255,.7)';
      c.lineWidth = 2;
      c.strokeRect(992, 520, 16, 380);
      write(c, '+60°', 978, 540, { font: MONO, size: 24, weight: 500, align: 'right', color: ICE });
      write(c, '−5°', 978, 900, { font: MONO, size: 24, weight: 500, align: 'right', color: ICE });
      write(c, `×${view(t).zoom.toFixed(1)}`, 984, 1236, {
        font: MONO,
        size: 30,
        weight: 500,
        align: 'right',
        color: ICE,
      });
      write(
        c,
        `ВІДСТАНЬ ${[14, 14, 9, 2, 1][stops.filter((s) => t > s.to - 0.1).length]} М`,
        98,
        1236,
        { font: MONO, size: 30, weight: 500, align: 'left', color: ICE },
      );
      const v = view(t);
      stops.forEach((s, i) => {
        const end = i < 3 ? stops[i + 1].from + 0.06 : REVEAL + 0.1;
        if (t < s.to - 0.14 || t > end) return;
        const [x, y] = toScreen(v, ...(s.at ?? [s.x, s.y]));
        const k = ease.out(span(t, s.to - 0.14, s.to + 0.06));
        const grow = mix(2.1, 1, k);
        const color = i === 3 ? HOT : ICE;
        const w = s.box[0] * v.zoom,
          h = s.box[1] * v.zoom;
        const pulse =
          i === 3 && t > s.to ? 1 + 0.03 * Math.sin((t - s.to) * 40) * span(t, s.to, LIGHT) : 1;
        c.save();
        c.globalAlpha *= k * (t > end - 0.06 ? 0.4 : 1);
        corners(c, x, y, w * grow * pulse, h * grow * pulse, 62, i === 3 ? 11 : 8, color);
        c.restore();
        const place = i === 3 ? 1128 : clamp(y + h / 2 + 26, 560, 1130);
        tag(c, x, place, s.name, s.verdict, color, span(t, s.to, s.to + 0.22));
      });
      c.restore();
    }
    if (t > REVEAL + 0.1) {
      const on = span(t, REVEAL + 0.1, REVEAL + 0.7);
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const d of dust) {
        const x = d.x + Math.sin(t * d.s + d.a) * 60,
          y = d.y - (t - REVEAL) * 26 * d.s + Math.cos(t * d.s * 1.3 + d.a) * 34;
        const far = Math.hypot(x - 540, y - 850);
        const a = on * Math.exp(-far / 330) * (0.45 + 0.4 * Math.sin(t * 3 * d.s + d.a));
        if (a < 0.02) continue;
        const g = c.createRadialGradient(x, y, 0, x, y, d.r * 2.6);
        g.addColorStop(0, `rgba(255,206,130,${a})`);
        g.addColorStop(1, 'rgba(255,170,70,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, d.r * 2.6, 0, 7);
        c.fill();
      }
      c.restore();
    }
    const v = view(t);
    const notes = [
      [4.0, [540, 713], [330, 648], 'left', '3 РЕЖИМИ', 'одна кнопка'],
      [4.22, [596, 714], [736, 648], 'right', 'USB-C', 'заряд від павербанка'],
      [4.44, [655, 860], [736, 868], 'right', '40 ГОДИН', 'на одному заряді'],
    ];
    for (const [at, dot, bend, side, a, b] of notes) {
      const k = span(t, at, at + 0.4);
      if (k <= 0) continue;
      const [x0, y0] = toScreen(v, ...dot),
        [x1, y1] = bend;
      const dir = side === 'left' ? -1 : 1;
      const line = ease.out(span(k, 0, 0.55));
      c.save();
      c.shadowColor = 'rgba(0,0,0,.75)';
      c.shadowBlur = 14;
      c.strokeStyle = '#fff';
      c.lineWidth = 3.5;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(mix(x0, x1, line), mix(y0, y1, line));
      c.stroke();
      c.fillStyle = HOT;
      c.beginPath();
      c.arc(x0, y0, 9 * Math.min(1, k * 4), 0, 7);
      c.fill();
      const f = ease.out(span(k, 0.4, 1));
      const tx = x1 + dir * 14;
      write(c, a, tx + dir * -26 * (1 - f), y1 + 12, {
        size: 62,
        align: side === 'left' ? 'right' : 'left',
        alpha: f,
        gap: 1,
      });
      const words =
        b === 'заряд від павербанка'
          ? ['заряд від', 'павербанка']
          : b === 'на одному заряді'
            ? ['на одному', 'заряді']
            : [b];
      words.forEach((w, i) => {
        write(c, w, tx + dir * -26 * (1 - f), y1 + 54 + i * 38, {
          font: '"Onest Variable"',
          size: 31,
          weight: 600,
          align: side === 'left' ? 'right' : 'left',
          alpha: f * 0.92,
        });
      });
      c.restore();
    }
    ['СВІТЛО', 'НА ВЕСЬ ВЕЧІР'].forEach((line, i) => {
      const k = span(t, 4.95 + i * 0.16, 5.15 + i * 0.16);
      if (k <= 0) return;
      c.save();
      c.translate(W / 2, 326 + i * 122);
      const s = mix(1.5, 1, ease.out(k));
      c.scale(s, s);
      c.shadowColor = 'rgba(0,0,0,.7)';
      c.shadowBlur = 24;
      write(c, line, 0, 38, { size: 120, gap: 3, alpha: clamp(k * 2), color: i ? '#fff' : HOT });
      c.restore();
    });
    const k = span(t, 5.55, 5.75);
    if (k > 0) {
      c.save();
      c.translate(212, 1068);
      const s = mix(1.7, 1, ease.back(k));
      c.scale(s, s);
      c.rotate(-0.045);
      c.globalAlpha = clamp(k * 3);
      c.shadowColor = 'rgba(0,0,0,.6)';
      c.shadowBlur = 24;
      c.fillStyle = HOT;
      roundRect(c, -150, -62, 300, 124, 18);
      c.fill();
      c.shadowColor = 'transparent';
      write(c, '1 190 ₴', 0, 31, { size: 88, color: '#1a1206' });
      c.restore();
      c.save();
      c.shadowColor = 'rgba(0,0,0,.8)';
      c.shadowBlur = 16;
      const n = ease.out(span(t, 5.75, 5.98));
      write(c, 'ЛІХТАР «СУТІНКИ»', mix(40, 68, n), 1186, {
        size: 44,
        align: 'left',
        alpha: n,
        gap: 1,
      });
      c.restore();
    }
    return true;
  }
  const look = (t) => ({
    fringe: t < REVEAL ? 0.028 : 0.012 + 0.1 * Math.exp(-(t - REVEAL) * 8),
    vignette: t < REVEAL ? 0.55 : 0.35,
    grain: t < REVEAL ? 0.03 : 0.024,
    flash: t >= REVEAL ? 0.75 * Math.exp(-(t - REVEAL) * 16) : 0,
    tint: [1, 0.86, 0.6],
    shutter: 0.6,
    sub:
      stops.some((s) => t > s.from - 0.05 && t < s.to + 0.05) || Math.abs(t - REVEAL - 0.3) < 0.35
        ? 14
        : 5,
  });
  return {
    scene,
    camera,
    draw,
    overlay,
    look,
    bloom: { strength: 0.34, radius: 0.62, threshold: 1.0 },
  };
}

function sound(s) {
  s.hum(0, 3.1, { f: 48, v: 0.3 });
  s.hiss(0, { f: 1900, q: 0.4, a: 0.05, d: 3, v: 0.06, room: 0 });
  for (let t = 0.1; t < 2.3; t += 0.55) {
    s.kick(t, 0.55);
    s.kick(t + 0.16, 0.32);
  }
  s.hiss(0, { type: 'highpass', f: 3000, d: 0.18, v: 0.25 });
  for (let t = 0.2; t < 2.2; t += 0.2) s.beep(t, { f: 980, d: 0.02, v: 0.05 });
  stops.forEach((p, i) => {
    s.whoosh(p.from - 0.05, p.to - p.from + 0.18, {
      v: 0.4,
      from: 400,
      to: 2800,
      end: 600,
      pan: [0.5, -0.6, 0.5, 0][i],
    });
    if (i < 3) {
      s.beep(p.to, { f: 1500, v: 0.2 });
      s.beep(p.to + 0.09, { f: 1500, v: 0.2 });
      s.tone(p.to + 0.2, { type: 'square', f: 196, f2: 165, d: 0.2, v: 0.13, low: [900, 300, 1] });
    }
  });
  let t = 2.42,
    gap = 0.12;
  while (t < LIGHT - 0.06) {
    s.beep(t, { f: 1980, d: 0.03, v: 0.22 });
    t += gap;
    gap *= 0.82;
    if (gap < 0.03) gap = 0.03;
  }
  s.tick(LIGHT - 0.03, { f: 2600, v: 0.5 });
  s.hiss(LIGHT, { f: 5200, q: 2, d: 0.05, v: 0.3 });
  s.hiss(LIGHT + 0.1, { f: 5200, q: 2, d: 0.04, v: 0.25 });
  s.boom(REVEAL, 0.75);
  s.whoosh(REVEAL, 0.9, { v: 0.4, from: 200, to: 1800, end: 300 });
  for (const [i, f] of [130.8, 196, 246.9, 329.6, 392, 587.3].entries())
    for (const m of [0.997, 1.003])
      s.tone(REVEAL + 0.02 * i, {
        type: 'sawtooth',
        f: f * m,
        a: 0.5,
        d: 3.6,
        v: 0.055,
        low: [500, 1500, 0.7],
        room: 0.6,
        pan: (i / 5 - 0.5) * 0.9,
      });
  // Далі теплий фон, щоб кінець не був німим
  for (const [at, notes, low] of [
    [4.75, [174.6, 220, 261.6, 329.6, 440], 87.3],
    [6.05, [130.8, 196, 246.9, 329.6, 493.9], 65.4],
  ]) {
    notes.forEach((f, i) => {
      for (const m of [0.997, 1.003])
        s.tone(at, {
          type: 'sawtooth',
          f: f * m,
          a: 0.5,
          d: 3.4,
          v: 0.085,
          low: [700, 1300, 0.7],
          room: 0.6,
          pan: (i / 4 - 0.5) * 0.9,
        });
    });
    s.tone(at, { f: low, a: 0.12, d: 2.8, v: 0.34 });
  }
  s.tone(REVEAL, { f: 65.4, a: 0.1, d: 2.8, v: 0.34 });
  [784, 987.8, 1174.7, 987.8, 1318.5, 1568].forEach((f, i) => {
    s.bell(5.95 + i * 0.22, f, { v: 0.12, d: 1.1, pan: i % 2 ? 0.45 : -0.45 });
  });
  [523.3, 659.3, 784, 987.8, 1174.7].forEach((f, i) => {
    s.bell(REVEAL + 0.25 + i * 0.13, f, { v: 0.1, d: 1.6, pan: i % 2 ? 0.4 : -0.4 });
  });
  for (const at of [4.0, 4.22, 4.44]) {
    s.tick(at + 0.02, { f: 1500, v: 0.22 });
    s.bell(at + 0.16, 1568, { v: 0.05, d: 0.4 });
  }
  for (const at of [5.05, 5.21]) {
    s.kick(at + 0.06, 0.7);
    s.hiss(at + 0.06, { type: 'lowpass', f: 2400, f2: 300, d: 0.14, v: 0.3 });
  }
  s.kick(5.7, 0.9);
  s.bell(5.7, 1046.5, { v: 0.16, d: 1.4 });
  for (let k = 3.9; k < 7.1; k += 0.62)
    for (let j = 0; j < 4; j++)
      s.tone(k + j * 0.045, {
        f: 4300,
        d: 0.022,
        v: 0.03,
        a: 0.006,
        room: 0.3,
        pan: Math.sin(k * 3) * 0.8,
      });
}
export default { seconds, build, sound };
