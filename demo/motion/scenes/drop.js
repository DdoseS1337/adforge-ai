// «Дроп»: ящик спорядження падає з неба, відкривається, а з нього вилітає товар, як здобич у грі.

import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  clamp,
  ease,
  H,
  inflate,
  mix,
  picture,
  random,
  shake,
  sheet,
  span,
  THREE,
  texture,
  W,
  write,
} from '../engine.js';

const seconds = 7.8;
const HIT = 0.46,
  OPEN = 2.34;
// Речі злітаються назад у рюкзак: кросівок, кружка, ліхтар
const STOW = { sneaker: 4.28, mug: 4.58, lantern: 4.88 };
const jolts = [
  [1.02, '#39a3ff'],
  [1.48, '#a64dff'],
  [1.9, '#ffb01f'],
];
const GOLD = '#ffc53d',
  PAPER = '#fbf3e2';

async function build(stage) {
  const scene = new THREE.Scene();
  const fogColor = new THREE.Color('#12262e');
  scene.fog = new THREE.Fog(fogColor, 12, 44);
  scene.environment = stage.room();
  scene.environmentIntensity = 0.2;
  const camera = new THREE.PerspectiveCamera(38, W / H, 0.5, 120);
  const moon = new THREE.DirectionalLight('#9cc4ff', 2.4);
  moon.position.set(-7, 9, -5);
  scene.add(moon);
  const fill = new THREE.DirectionalLight('#cfe4ff', 0.75);
  fill.position.set(4, 5, 12);
  scene.add(fill);
  const seamLight = new THREE.PointLight('#39a3ff', 0, 12, 1.6);
  seamLight.position.set(0, 1.35, 1.9);
  scene.add(seamLight);
  const inner = new THREE.PointLight('#ffb84a', 0, 30, 1.4);
  inner.position.set(0, 1.9, 0.2);
  scene.add(inner);
  const roll = random(11);

  // Небо, ліс, земля
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 70),
    new THREE.MeshBasicMaterial({
      fog: false,
      map: texture(
        sheet(64, 1024, (c) => {
          const g = c.createLinearGradient(0, 0, 0, 1024);
          g.addColorStop(0, '#05080f');
          g.addColorStop(0.42, '#0e2230');
          g.addColorStop(0.6, '#2b5566');
          g.addColorStop(0.68, '#3d6b75');
          g.addColorStop(1, '#12262e');
          c.fillStyle = g;
          c.fillRect(0, 0, 64, 1024);
        }),
      ),
    }),
  );
  sky.renderOrder = -10;
  sky.material.depthWrite = false;
  sky.position.set(0, 12, -42);
  scene.add(sky);
  const pine = (c, x, y, h) => {
    const w = h * 0.36;
    c.beginPath();
    c.moveTo(x, y - h);
    const n = 11;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const half = (w / 2) * k * (0.86 + roll() * 0.28);
      c.lineTo(x + half, y - h + h * 0.94 * k);
      c.lineTo(x + half * 0.74, y - h + h * 0.94 * k - h * 0.012);
    }
    c.lineTo(x + w * 0.05, y);
    c.lineTo(x - w * 0.05, y);
    for (let i = n; i >= 1; i--) {
      const k = i / n;
      const half = (w / 2) * k * (0.86 + roll() * 0.28);
      c.lineTo(x - half * 0.74, y - h + h * 0.94 * k - h * 0.012);
      c.lineTo(x - half, y - h + h * 0.94 * k);
    }
    c.closePath();
    c.fill();
  };
  const woods = [
    [-30, 44, 15, '#3f7480', '#86b7b8', 34],
    [-20, 32, 12.5, '#1d434e', '#5c9097', 20],
    [-11.5, 24, 12, '#081419', '#23474f', 11],
  ].map(([z, wide, tall, color, mist, count]) => {
    const art = sheet(2048, Math.round((2048 * tall) / wide), (c, w, h) => {
      c.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5 + (roll() - 0.5) * 0.7) / count) * w;
        if (z > -15 && Math.abs(x / w - 0.5) < 0.12) continue;
        pine(c, x, h, h * (0.55 + roll() * 0.42));
      }
      if (z < -15) c.fillRect(0, h * 0.86, w, h * 0.14);
      c.globalCompositeOperation = 'source-atop';
      const g = c.createLinearGradient(0, h * 0.42, 0, h * 0.96);
      g.addColorStop(0, `${mist}00`);
      g.addColorStop(1, `${mist}ff`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'destination-out';
      const f = c.createLinearGradient(0, h * 0.88, 0, h);
      f.addColorStop(0, 'rgba(0,0,0,0)');
      f.addColorStop(1, '#000');
      c.fillStyle = f;
      c.fillRect(0, h * 0.88, w, h * 0.12);
    });
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(wide, tall),
      new THREE.MeshBasicMaterial({ map: texture(art), transparent: true, fog: false }),
    );
    m.position.set(0, tall / 2 - 0.4, z);
    scene.add(m);
    return m;
  });
  const soil = sheet(1024, 1024, (c, w, h) => {
    c.fillStyle = '#7b7f7c';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const g = 60 + roll() * 130;
      c.fillStyle = `rgba(${g},${g},${g},.35)`;
      const r = 1 + roll() ** 3 * 9;
      c.beginPath();
      c.ellipse(roll() * w, roll() * h, r, r * (0.6 + roll() * 0.4), roll() * 3, 0, 7);
      c.fill();
    }
  });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 70),
    new THREE.MeshStandardMaterial({
      color: '#42504d',
      roughness: 0.82,
      map: texture(soil, { repeat: [16, 14] }),
      bumpMap: texture(soil, { color: false, repeat: [16, 14] }),
      bumpScale: 3.2,
      depthWrite: false,
    }),
  );
  ground.renderOrder = -5;
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -18;
  scene.add(ground);
  const blob = (stops) =>
    texture(
      sheet(256, 256, (c) => {
        const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
        stops.forEach(([k, color]) => {
          g.addColorStop(k, color);
        });
        c.fillStyle = g;
        c.fillRect(0, 0, 256, 256);
      }),
    );
  const under = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 5),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: blob([
        [0, 'rgba(0,0,0,.95)'],
        [0.5, 'rgba(0,0,0,.8)'],
        [1, 'rgba(0,0,0,0)'],
      ]),
    }),
  );
  under.rotation.x = -Math.PI / 2;
  under.position.y = 0.012;
  scene.add(under);
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(17, 13),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      map: blob([
        [0, 'rgba(255,190,90,.9)'],
        [0.35, 'rgba(255,150,50,.34)'],
        [1, 'rgba(255,120,20,0)'],
      ]),
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.02, 0.4);
  scene.add(pool);
  const wave = new THREE.Mesh(
    new THREE.RingGeometry(0.965, 1, 128),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: '#ffd9a0',
      side: THREE.DoubleSide,
    }),
  );
  wave.rotation.x = -Math.PI / 2;
  wave.position.y = 0.03;
  scene.add(wave);

  // Ящик
  const grain = texture(
    sheet(256, 256, (c) => {
      const d = c.createImageData(256, 256);
      for (let i = 0; i < d.data.length; i += 4) {
        const g = 110 + roll() * 70;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = g;
        d.data[i + 3] = 255;
      }
      c.putImageData(d, 0, 0);
    }),
    { color: false, repeat: [3, 3] },
  );
  const shell = new THREE.MeshStandardMaterial({
    color: '#f2720c',
    roughness: 0.5,
    metalness: 0.08,
    bumpMap: grain,
    bumpScale: 0.6,
    envMapIntensity: 1.6,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: '#151a18',
    roughness: 0.7,
    bumpMap: grain,
    bumpScale: 0.6,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: '#b9c0bd',
    roughness: 0.32,
    metalness: 0.95,
    envMapIntensity: 2.4,
  });
  const orange = new THREE.MeshStandardMaterial({
    color: '#efe6d0',
    roughness: 0.42,
    metalness: 0.05,
    envMapIntensity: 1.4,
  });
  const crate = new THREE.Group();
  scene.add(crate);
  const part = (parent, w, h, d, r, x, y, z, material) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 5, r), material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const BW = 3.3,
    BH = 1.3,
    BD = 2.2;
  // Корпус порожнистий: чотири стінки й дно, щоб видно було світло зсередини.
  part(crate, BW, BH, 0.16, 0.07, 0, BH / 2, BD / 2 - 0.08, shell);
  part(crate, BW, BH, 0.16, 0.07, 0, BH / 2, -BD / 2 + 0.08, shell);
  part(crate, 0.16, BH, BD, 0.07, -BW / 2 + 0.08, BH / 2, 0, shell);
  part(crate, 0.16, BH, BD, 0.07, BW / 2 - 0.08, BH / 2, 0, shell);
  part(crate, BW, 0.14, BD, 0.06, 0, 0.09, 0, dark);
  const inside = new THREE.Mesh(
    new THREE.PlaneGeometry(BW - 0.3, BD - 0.3),
    new THREE.MeshBasicMaterial({
      color: '#000',
      fog: false,
      map: texture(
        sheet(256, 256, (c) => {
          const g = c.createRadialGradient(128, 128, 0, 128, 128, 170);
          g.addColorStop(0, '#fff');
          g.addColorStop(0.45, '#d9a26a');
          g.addColorStop(1, '#5a2408');
          c.fillStyle = g;
          c.fillRect(0, 0, 256, 256);
        }),
      ),
    }),
  );
  inside.rotation.x = -Math.PI / 2;
  inside.position.y = BH - 0.16;
  crate.add(inside);
  const lid = new THREE.Group();
  lid.position.set(0, BH + 0.05, -BD / 2);
  crate.add(lid);
  part(lid, BW + 0.08, 0.5, BD + 0.08, 0.13, 0, 0.27, BD / 2, shell);
  const foam = part(
    lid,
    BW - 0.4,
    0.06,
    BD - 0.4,
    0.03,
    0,
    0.0,
    BD / 2,
    new THREE.MeshStandardMaterial({
      color: '#1b1511',
      roughness: 1,
      bumpMap: grain,
      bumpScale: 1.4,
      emissive: '#ff9a2a',
      emissiveIntensity: 0,
    }),
  );
  for (const x of [-1.18, -0.42, 0.42, 1.18]) {
    part(lid, 0.2, 0.1, BD + 0.14, 0.04, x, 0.5, BD / 2, shell);
  }
  for (const x of [-1.42, 1.42]) {
    part(crate, 0.2, BH - 0.08, 0.12, 0.05, x, BH / 2, BD / 2 + 0.03, shell);
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      part(
        crate,
        0.24,
        0.3,
        0.24,
        0.06,
        (x * BW) / 2 - x * 0.09,
        0.15,
        (z * BD) / 2 - z * 0.09,
        steel,
      );
      part(
        lid,
        0.24,
        0.24,
        0.24,
        0.06,
        (x * (BW + 0.08)) / 2 - x * 0.09,
        0.42,
        BD / 2 + (z * (BD + 0.08)) / 2 - z * 0.09,
        steel,
      );
    }
  const seam = new THREE.Mesh(
    new THREE.BoxGeometry(BW + 0.02, 0.055, BD + 0.02),
    new THREE.MeshBasicMaterial({ color: '#000', fog: false }),
  );
  seam.position.y = BH + 0.02;
  crate.add(seam);
  const latches = [-0.86, 0.86].map((x) => {
    const g = new THREE.Group();
    g.position.set(x, BH - 0.12, BD / 2 + 0.09);
    part(g, 0.42, 0.5, 0.1, 0.04, 0, 0.1, 0, orange);
    part(g, 0.3, 0.09, 0.1, 0.03, 0, -0.04, 0.06, steel);
    crate.add(g);
    return g;
  });
  const label = sheet(1500, 620, (c, w, h) => {
    write(c, 'ПІВНІЧ', w / 2, 330, { size: 330, gap: 26, color: '#efe9da' });
    c.fillStyle = '#efe9da';
    c.fillRect(160, 398, w - 320, 10);
    write(c, 'ВАНТАЖ 06 · НА ВИХІДНІ', w / 2, 512, { size: 100, gap: 9, color: '#efe9da' });
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i++) {
      c.globalAlpha = 0.25 + roll() * 0.7;
      c.beginPath();
      c.arc(roll() * w, roll() * h, roll() ** 3 * 7, 0, 7);
      c.fill();
    }
    for (const x of [0.267, 0.4, 0.528, 0.655, 0.79]) {
      c.globalAlpha = 1;
      c.fillRect(w * x, 60, 9, 290);
    }
  });
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(2.05, 0.847),
    new THREE.MeshStandardMaterial({
      map: texture(label),
      transparent: true,
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  decal.position.set(0, 0.6, BD / 2 + 0.006);
  crate.add(decal);
  for (const s of [-1, 1]) {
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(BW + 0.02, 0.085),
      new THREE.MeshStandardMaterial({
        roughness: 0.6,
        map: texture(
          sheet(1024, 32, (c) => {
            c.fillStyle = '#efe6d0';
            c.fillRect(0, 0, 1024, 32);
            c.fillStyle = '#15120f';
            for (let x = -40; x < 1064; x += 46) {
              c.beginPath();
              c.moveTo(x, 32);
              c.lineTo(x + 22, 32);
              c.lineTo(x + 44, 0);
              c.lineTo(x + 22, 0);
              c.fill();
            }
          }),
        ),
      }),
    );
    if (s > 0) {
      stripe.position.set(0, 0.2, BD / 2 + 0.094);
      stripe.scale.x = 0.8;
      crate.add(stripe);
    }
  }

  // Світло з ящика
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(3.1, 1.25, 11, 64, 1, true),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, power: { value: 0 } },
      vertexShader:
        'varying vec2 at; varying vec3 n, e; void main(){ at = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 at; varying vec3 n, e; uniform float t, power; float h(float x){ return fract(sin(x * 127.1) * 43758.5); } float s(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.), f * f * (3. - 2. * f)); }
      void main(){ float soft = pow(abs(dot(normalize(n), normalize(e))), 2.6); float up = pow(1. - at.y, 1.7); float streak = .55 + .9 * s(at.x * 46. + t * .9) * s(at.x * 19. - t * .6); gl_FragColor = vec4(vec3(1., .62, .2) * soft * up * streak * power, 1.); }`,
    }),
  );
  beam.material.depthTest = false;
  beam.position.y = BH + 5.4;
  scene.add(beam);
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 13),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, power: { value: 0 } },
      vertexShader:
        'varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 p; uniform float t, power; float h(float x){ return fract(sin(x * 91.7) * 43758.5); } float s(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(mod(i + 1., 22.)), f * f * (3. - 2. * f)); }
      void main(){ float r = length(p), a = (atan(p.y, p.x) / 6.28318 + .5) * 22.; float ray = s(mod(a + t * .55, 22.)) * .7 + s(mod(a * 1. - t * .8 + 7., 22.)) * .5; ray = smoothstep(.45, 1.05, ray); float body = exp(-r * 3.6) * .55 + ray * exp(-r * 2.5) * .75; gl_FragColor = vec4(vec3(1., .58, .18) * body * smoothstep(1., .72, r) * power, 1.); }`,
    }),
  );
  halo.renderOrder = 3;
  scene.add(halo);

  // Пил, іскри, жарини
  const puffArt = texture(
    sheet(256, 256, (c) => {
      for (let i = 0; i < 46; i++) {
        const a = roll() * 7,
          d = roll() * 62,
          r = 26 + roll() * 44;
        const x = 128 + Math.cos(a) * d,
          y = 128 + Math.sin(a) * d;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,.12)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 256, 256);
      }
    }),
  );
  const mist = Array.from({ length: 9 }, (_, i) => {
    const m = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: puffArt,
        transparent: true,
        depthWrite: false,
        opacity: 0.2,
        rotation: roll() * 6,
      }),
    );
    m.userData = { x: (i / 8 - 0.5) * 17, v: 0.12 + roll() * 0.2 };
    m.position.set(0, 0.7 + roll() * 1.1, -9 + roll() * 4);
    m.scale.set(9 + roll() * 5, 4 + roll() * 2, 1);
    scene.add(m);
    return m;
  });
  const puffs = Array.from({ length: 84 }, (_, i) => {
    const m = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: puffArt,
        transparent: true,
        depthWrite: false,
        opacity: 0,
        color: '#9fb0ae',
        rotation: roll() * 6,
      }),
    );
    m.userData = {
      a: roll() * Math.PI * 2,
      v: 3.2 + roll() * 6.5,
      up: 0.5 + roll() ** 2 * 3.4,
      s: 0.9 + roll() * 1.6,
      l: 1.1 + roll() * 1.1,
      spin: (roll() - 0.5) * 1.2,
      r0: roll() * 6,
    };
    m.renderOrder = i % 3 ? 1 : 5;
    scene.add(m);
    return m;
  });
  const count = 240;
  const sparks = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.028, 8, 6),
    new THREE.MeshBasicMaterial({ fog: false }),
    count,
  );
  sparks.frustumCulled = false;
  scene.add(sparks);
  const spark = Array.from({ length: count }, (_, i) => ({
    a: roll() * 7,
    v: 1.2 + roll() * 6,
    up: 5.5 + roll() * 12,
    z: roll(),
    late: i < 170 ? roll() * 0.12 : 0.3 + roll() * 3.4,
    drag: 1.1 + roll() * 1.4,
    slow: i >= 170,
    s: 0.5 + roll() * 1.1,
    l: 0.8 + roll() * 1.2,
    w: 2 + roll() * 4,
  }));
  const flash = new THREE.Color();

  // Здобич
  const images = Object.fromEntries(
    await Promise.all(
      ['backpack', 'mug', 'lantern', 'sneaker'].map(async (n) => [
        n,
        await picture(`/assets/${n}.png`),
      ]),
    ),
  );
  const hero = new THREE.Group();
  scene.add(hero);
  const pack = inflate(images.backpack, {
    height: 2.62,
    roundness: 4.2,
    depth: 0.5,
    glow: 0.42,
    rough: 0.8,
  });
  pack.renderOrder = 8;
  hero.add(pack);
  const loot = [
    ['mug', 1.26, [-1.56, 4.62], 2.05, 2.62],
    ['lantern', 1.34, [1.56, 4.5], 2.05, 2.74],
    ['sneaker', 0.55, [-1.46, 3.42], 2.6, 2.86],
  ].map(([name, height, to, roundness, at], i) => {
    const m = inflate(images[name], {
      height,
      roundness,
      depth: name === 'sneaker' ? 0.28 : undefined,
      glow: 0.5,
      rough: 0.5,
    });
    m.renderOrder = 9;
    m.userData.to = to;
    m.userData.at = at;
    m.userData.i = i;
    m.userData.stow = STOW[name];
    scene.add(m);
    return m;
  });
  const box = new THREE.Object3D();

  function draw(t) {
    const k = span(t, OPEN, OPEN + 0.34);
    // Падіння, удар, поштовхи
    let y = 0,
      tilt = 0,
      squash = 1;
    if (t < HIT) {
      y = 4.5 * (1 - (t / HIT) ** 1.9);
      tilt = 0.32 * (1 - t / HIT);
    } else squash = 1 - 0.16 * Math.exp(-(t - HIT) * 13) * Math.cos((t - HIT) * 34);
    let glow = 0;
    flash.set('#39a3ff');
    jolts.forEach(([at, color], i) => {
      if (t < at) return;
      const d = t - at;
      y += Math.max(0, Math.sin(Math.min(1, d / 0.17) * Math.PI)) * (0.16 + i * 0.09);
      tilt += Math.exp(-d * 11) * Math.sin(d * 46) * (0.045 + i * 0.022) * (i % 2 ? -1 : 1);
      flash.set(color);
      glow = 0.5 + i * 0.42 + 1.5 * Math.exp(-d * 7);
    });
    if (t > 2.02 && t < OPEN) {
      const f = span(t, 2.02, OPEN);
      tilt += Math.sin(t * 120) * 0.012 * f;
      y += Math.abs(Math.sin(t * 90)) * 0.03 * f;
      glow += f * 2.4;
    }
    crate.position.y = y;
    crate.rotation.z = tilt;
    crate.rotation.y = 0.2 - 0.08 * span(t, 0.5, OPEN) - 0.12 * ease.out(k);
    crate.scale.set(1 + (1 - squash) * 0.5, squash, 1 + (1 - squash) * 0.5);
    seam.material.color.copy(flash).multiplyScalar(t > OPEN ? 1.3 : glow * 2.4);
    seamLight.color.copy(flash);
    seamLight.intensity = t > OPEN ? 0 : glow * 7;
    latches[0].rotation.x = 1.9 * ease.back(span(t, 1.5, 1.62));
    latches[1].rotation.x = 1.9 * ease.back(span(t, 1.92, 2.04));
    lid.rotation.x = -(t < OPEN
      ? 0.03 * span(t, 2.02, OPEN)
      : 1.98 * (1 + 0.16 * Math.exp(-(t - OPEN) * 5) * Math.sin((t - OPEN) * 17)) * ease.out(k));
    const burst = t > OPEN ? Math.exp(-(t - OPEN) * 3.2) : 0;
    const lit = ease.out(k);
    inner.intensity = lit * (15 + 46 * burst);
    inside.material.color.setRGB(4.2 * lit, 2.5 * lit, 0.95 * lit);
    foam.material.emissiveIntensity = lit * 0.05;
    seam.visible = t < OPEN + 0.03;
    beam.material.uniforms.t.value = halo.material.uniforms.t.value = t;
    beam.material.uniforms.power.value = lit * (0.3 + 0.9 * burst);
    halo.material.uniforms.power.value = lit * (0.2 + 1.0 * burst);
    pool.material.opacity = lit * (0.24 + 0.6 * burst);
    woods.forEach((m, i) => {
      const w = lit * [0.1, 0.22, 0.3][i] * (1 + 3 * burst);
      m.material.color.setRGB(1 + w * 1.5, 1 + w * 0.5, 1 - w * 0.3);
    });
    mist.forEach((m) => {
      m.position.x = m.userData.x + t * m.userData.v;
      m.material.color.setRGB(
        0.36 + 0.3 * lit * (0.3 + burst),
        0.55 + 0.05 * lit,
        0.58 - 0.16 * lit,
      );
    });
    under.material.opacity = t < HIT ? (t / HIT) ** 4 : 0.95 - y * 0.8;
    const ring = span(t, HIT, HIT + 0.45),
      ring2 = span(t, OPEN, OPEN + 0.5);
    wave.visible = (ring > 0 && ring < 1) || (ring2 > 0 && ring2 < 1);
    wave.scale.setScalar(1.5 + (ring < 1 ? ease.out(ring) : ease.out(ring2)) * 6);
    wave.material.opacity = ring < 1 ? (1 - ring) ** 1.5 * 0.22 : (1 - ring2) ** 1.5 * 0.7;
    wave.material.color.setRGB(...(ring < 1 ? [0.7, 0.9, 1] : [3, 1.8, 0.7]));
    puffs.forEach((m, i) => {
      const u = m.userData;
      const from = i < 60 ? HIT : OPEN;
      const d = t - from;
      if (d <= 0 || d > u.l * 1.15) {
        m.visible = false;
        return;
      }
      m.visible = true;
      const e = (1 - Math.exp(-2.9 * d)) / 2.9;
      const r = 1.5 + u.v * e;
      m.position.set(Math.cos(u.a) * r, 0.25 + u.up * e * 0.8, Math.sin(u.a) * r * 0.8 + 0.3);
      m.scale.setScalar(u.s * (1 + 3.1 * e));
      m.material.rotation = u.r0 + u.spin * d;
      m.material.opacity =
        Math.min(1, d * 18) * (1 - d / (u.l * 1.15)) ** 1.6 * (i < 60 ? 0.34 : 0.2);
      m.material.color.setRGB(...(i < 60 ? [0.62, 0.74, 0.76] : [0.95, 0.62, 0.32]));
    });
    spark.forEach((p, i) => {
      const d = t - OPEN - p.late;
      const on = d > 0 && d < (p.slow ? 3 : p.l * 1.5);
      if (on) {
        const e = (1 - Math.exp(-p.drag * d)) / p.drag;
        if (p.slow)
          box.position.set(
            Math.cos(p.a) * p.v * 0.5 + Math.sin(d * p.w + p.a) * 0.22,
            1.3 + d * (0.7 + p.z * 1.2),
            Math.sin(p.a) * 1.2,
          );
        else
          box.position.set(
            Math.cos(p.a) * p.v * e,
            1.4 + p.up * e - 4.6 * d * d * 0.5,
            Math.sin(p.a) * p.v * e * 0.8,
          );
        const f = p.slow ? Math.sin(clamp(d / 3) * Math.PI) : 1 - d / (p.l * 1.5);
        box.scale.setScalar(p.s * f * (p.slow ? 0.8 : 1));
      } else box.scale.setScalar(0);
      box.updateMatrix();
      sparks.setMatrixAt(i, box.matrix);
      sparks.setColorAt(i, flash.setRGB(6, 3, 0.8));
    });
    sparks.instanceMatrix.needsUpdate = true;
    sparks.instanceColor.needsUpdate = true;
    // Рюкзак і супутники
    const rise = span(t, OPEN + 0.06, OPEN + 0.72);
    hero.visible = rise > 0;
    const up = ease.back(rise, 1.25);
    const d = Math.max(0, t - OPEN - 0.06);
    const calm = Math.exp(-d * 2.1);
    const gulp = Object.values(STOW).reduce((sum, at) => {
      const w = t - at - 0.27;
      return w > 0 ? sum + 0.13 * Math.exp(-w * 9) * Math.sin(w * 27) : sum;
    }, 0);
    const size = mix(0.25, 1, ease.out(rise)) * (1 + 0.07 * ease.out(span(t, 5.3, 5.6)));
    hero.position.set(
      0,
      mix(0.9, 3.93, up) + Math.sin(d * 1.9) * 0.05 - gulp * 0.9,
      mix(0, 0.9, rise),
    );
    hero.scale.set(size * (1 + gulp), size * (1 - gulp), size);
    hero.rotation.set(
      0.04 * Math.sin(d * 1.4),
      1.0 * calm * Math.cos(d * 8.5) + 0.26 * Math.sin(d * 1.25),
      0.1 * calm * Math.sin(d * 10),
    );
    loot.forEach((m) => {
      const u = m.userData;
      const q = span(t, u.at, u.at + 0.55);
      m.visible = q > 0;
      const e = ease.back(q, 1.4),
        w = Math.max(0, t - u.at);
      m.position.set(
        mix(0, u.to[0], e),
        mix(1.8, u.to[1], e) + Math.sin(w * 2.1 + u.i * 2) * 0.06 + Math.sin(q * Math.PI) * 0.7,
        mix(0.2, 0.6, q),
      );
      m.scale.setScalar(mix(0.2, 1, ease.out(q)));
      m.rotation.set(
        0,
        0.9 * Math.exp(-w * 2.2) * Math.cos(w * 9) + 0.3 * Math.sin(w * 1.5 + u.i),
        (u.i === 2 ? -0.18 : [0.14, -0.12][u.i]) + (1 - q) * 3 * (u.i % 2 ? 1 : -1),
      );
      const g = span(t, u.stow, u.stow + 0.28);
      if (g > 0) {
        const pull = ease.in(g);
        m.position.set(
          mix(m.position.x, 0, pull),
          mix(m.position.y, hero.position.y + 0.55, pull) + Math.sin(g * Math.PI) * 1.05,
          mix(0.6, 0.75, g),
        );
        m.scale.multiplyScalar(mix(1, 0.42, pull));
        m.rotation.z += g * 2.4 * (u.i === 1 ? 1 : -1);
        m.visible = g < 1;
      }
    });
    halo.position.set(0, hero.position.y, -0.6);
    halo.scale.setScalar(0.4 + 0.6 * lit);
    // Камера
    const push = ease.inOut(span(t, HIT, OPEN)),
      back = ease.out(span(t, OPEN, OPEN + 0.62));
    const [ax, ay] = shake(t, HIT, 0.34, 0.6),
      [bx, by] = shake(t, OPEN, 0.26, 0.6);
    let jx = 0,
      jy = 0;
    jolts.forEach(([at], i) => {
      const [x, z] = shake(t, at, 0.05 + i * 0.03, 0.25);
      jx += x;
      jy += z;
    });
    const [px, py] = shake(t, 5.76, 0.07, 0.3);
    camera.position.set(
      ax + bx + jx + px + mix(0.5, -0.1, push) + back * 0.36 * Math.sin((t - OPEN) * 0.7),
      mix(mix(2.5, 2.9, push), 3.1, back) + ay + by + jy + py,
      mix(mix(12.8, 10.2, push), 12.7 - 0.35 * span(t, OPEN + 0.6, seconds), back),
    );
    camera.lookAt(
      camera.position.x * 0.25,
      mix(mix(1.75, 1.35, push), 3.42, back) + (ay + by + jy) * 0.6,
      0,
    );
  }

  const plus = [
    [3.36, 872, 1010, '+22 Л', 'обʼєму'],
    [3.66, 214, 1168, '+6', 'кишень'],
    [3.96, 872, 1130, '+100', 'до спокою'],
  ];
  const chamfer = (c, x, y, w, h, k) => {
    c.beginPath();
    c.moveTo(x + k, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w, y + h - k);
    c.lineTo(x + w - k, y + h);
    c.lineTo(x, y + h);
    c.lineTo(x, y + k);
    c.closePath();
  };
  function overlay(c, t) {
    if (t < 0.5) return false;
    c.save();
    c.shadowColor = 'rgba(0,0,0,.6)';
    c.shadowBlur = 26;
    const out = span(t, OPEN - 0.02, OPEN + 0.1);
    if (out < 1) {
      const a = span(t, 0.52, 0.62),
        b = span(t, 0.66, 0.76);
      const j =
        1 + jolts.reduce((s, [at]) => s + (t > at ? 0.07 * Math.exp(-(t - at) * 14) : 0), 0);
      c.save();
      c.globalAlpha = 1 - out;
      c.translate(W / 2, 400);
      c.scale(j, j);
      if (a > 0) {
        c.save();
        const s = mix(1.8, 1, ease.out(a));
        c.scale(s, s);
        write(c, 'ДРОП', 0, 20, { size: 220, gap: 14, alpha: a, color: PAPER });
        c.restore();
      }
      if (b > 0) {
        c.save();
        const s = mix(1.6, 1, ease.out(b));
        c.scale(s, s);
        write(c, 'НА ВИХІДНІ', 0, 142, { size: 112, gap: 8, alpha: b, color: '#ff8a3d' });
        c.restore();
      }
      c.restore();
    }
    const line = (at, y, words, size, color) => {
      const n = span(t, at, at + 0.16);
      if (n <= 0) return;
      c.save();
      c.translate(W / 2, y);
      const s = mix(1.6, 1, ease.out(n));
      c.scale(s, s);
      write(c, words, 0, size * 0.31, { size, gap: 3, alpha: clamp(n * 2), color });
      c.restore();
    };
    line(2.9, 330, 'УСЕ ПОТРІБНЕ', 128, PAPER);
    line(5.3, 440, 'В ОДНОМУ РЮКЗАКУ', 98, GOLD);
    for (const [at, x, y, a, b] of plus) {
      const k = span(t, at, at + 0.16),
        f = 1 - span(t, at + 0.44, at + 0.6);
      if (k <= 0 || f <= 0) continue;
      const lift = (t - at) * 40;
      c.save();
      c.globalAlpha = f * clamp(k * 3);
      c.translate(x, y - lift);
      const s = mix(0.3, 1, ease.back(k, 2.6));
      c.scale(s, s);
      write(c, a, 0, 0, { size: 108, color: GOLD });
      write(c, b, 0, 46, { font: '"Onest Variable"', size: 40, weight: 600, color: PAPER });
      c.restore();
    }
    // Картка предмета, як в інвентарі гри: назва, обʼєм, ціна
    const r = ease.out(span(t, 5.52, 5.72));
    if (r > 0) {
      c.save();
      c.globalAlpha = r;
      c.translate(0, 34 * (1 - r));
      c.shadowBlur = 40;
      chamfer(c, 66, 1082, 948, 156, 26);
      c.fillStyle = 'rgba(6,15,19,.86)';
      c.fill();
      c.shadowColor = 'transparent';
      c.strokeStyle = 'rgba(255,197,61,.75)';
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = GOLD;
      c.fillRect(66, 1108, 8, 130);
      write(c, 'РЮКЗАК «ПІВНІЧ»', 104, 1162, { size: 62, align: 'left', color: PAPER, gap: 1 });
      write(c, 'вощена бавовна, 22 літри', 104, 1210, {
        font: '"Onest Variable"',
        size: 33,
        weight: 600,
        align: 'left',
        color: 'rgba(251,243,226,.82)',
      });
      c.restore();
    }
    const q = span(t, 5.62, 5.76);
    if (q > 0) {
      c.save();
      c.translate(822, 1160);
      const s =
        mix(2.1, 1, ease.out(q)) *
        (t > 5.76 ? 1 + 0.05 * Math.exp(-(t - 5.76) * 7) * Math.sin((t - 5.76) * 32) : 1);
      c.scale(s, s);
      write(c, '2 450 ₴', 0, 34, { size: 104, color: '#ff8a3d', alpha: clamp(q * 3) });
      c.restore();
    }
    c.restore();
    return true;
  }
  const look = (t) => ({
    fringe:
      0.012 +
      0.1 * (t > HIT ? Math.exp(-(t - HIT) * 8) : 0) +
      0.14 * (t > OPEN ? Math.exp(-(t - OPEN) * 7) : 0),
    vignette: 0.38,
    grain: 0.03,
    flash:
      t >= OPEN
        ? 0.9 * Math.exp(-(t - OPEN) * 15)
        : t >= HIT
          ? 0.35 * Math.exp(-(t - HIT) * 22)
          : 0,
    tint: t >= OPEN ? [1, 0.88, 0.62] : [0.8, 0.92, 1],
    exposure: 1.12,
    shutter: 0.6,
    sub: t < HIT + 0.2 || (t > OPEN - 0.05 && t < OPEN + 0.9) ? 16 : 8,
  });
  return {
    scene,
    camera,
    draw,
    overlay,
    look,
    bloom: { strength: 0.45, radius: 0.65, threshold: 1.1 },
  };
}

function sound(s) {
  s.tone(0, {
    type: 'sawtooth',
    f: 1500,
    f2: 260,
    bend: HIT,
    a: HIT * 0.9,
    d: 0.03,
    v: 0.1,
    low: [2400, 900, 1],
  });
  s.whoosh(0, HIT + 0.05, { v: 0.45, from: 1800, to: 700, end: 300 });
  s.boom(HIT, 1);
  s.hiss(HIT, { type: 'highpass', f: 1800, d: 0.3, v: 0.3, room: 0.4 });
  for (let i = 0; i < 9; i++)
    s.tick(HIT + 0.12 + i * 0.05 + (i % 3) * 0.02, { f: 700 + (i % 4) * 260, v: 0.1 });
  s.hum(HIT, 1.95, { f: 50, v: 0.32 });
  jolts.forEach(([at], i) => {
    s.kick(at, 0.95);
    s.tone(at, {
      type: 'square',
      f: 310 + i * 70,
      f2: 180,
      d: 0.09,
      v: 0.16,
      low: [2600, 500, 4],
      room: 0.3,
    });
    s.bell(at + 0.02, [440, 554.4, 659.3][i], { v: 0.16, d: 0.7 });
    s.hiss(at + 0.09, { f: 2600, q: 2, d: 0.04, v: 0.25 });
  });
  s.riser(1.9, OPEN - 1.9, 0.4);
  for (let t = 2.02, g = 0.055; t < OPEN; t += g) s.tick(t, { f: 900, v: 0.14 });
  s.boom(OPEN, 1);
  s.hiss(OPEN, { type: 'highpass', f: 5000, d: 1.4, v: 0.16, room: 0.6 });
  for (const [i, f] of [146.8, 220, 293.7, 370, 440, 587.3, 659.3].entries())
    for (const m of [0.996, 1.004])
      s.tone(OPEN + i * 0.012, {
        type: 'sawtooth',
        f: f * m,
        a: 0.03,
        d: 2.6,
        v: 0.075,
        low: [4200, 500, 1],
        room: 0.55,
        pan: (i / 6 - 0.5) * 1.1,
      });
  [2.62, 2.74, 2.86].forEach((t, i) => {
    s.tone(t, { f: 360, f2: 900 + i * 160, bend: 0.07, d: 0.09, v: 0.3 });
  });
  for (const t of [3.06, 5.46]) {
    s.kick(t, 0.7);
    s.hiss(t, { type: 'lowpass', f: 2600, f2: 300, d: 0.13, v: 0.32 });
  }
  [
    [3.36, 880],
    [3.66, 1108.7],
    [3.96, 1318.5],
  ].forEach(([t, f]) => {
    s.bell(t + 0.03, f, { v: 0.16, d: 0.7 });
    s.bell(t + 0.1, f * 1.5, { v: 0.1, d: 0.6 });
  });
  Object.values(STOW).forEach((at, i) => {
    s.whoosh(at - 0.02, 0.3, { v: 0.35, from: 700, to: 2600, end: 500, pan: [-0.6, -0.6, 0.6][i] });
    s.tone(at + 0.27, { f: 700 + i * 90, f2: 210, bend: 0.07, d: 0.11, v: 0.42 });
    s.hiss(at + 0.27, { type: 'lowpass', f: 1600, f2: 300, d: 0.08, v: 0.3 });
  });
  const beat = 0.3;
  const notes = [73.4, 0, 73.4, 87.3, 0, 98, 73.4, 0, 65.4, 0, 73.4, 73.4];
  for (let i = 0; i < 15; i++) {
    const t = 3.36 + i * beat;
    if (t > 7.6) break;
    if (i % 4 === 0) s.kick(t, 0.85);
    if (i % 4 === 2) s.clap(t, 0.34);
    s.hat(t, 0.09);
    s.hat(t + beat / 2, 0.05);
    const n = notes[i % notes.length];
    if (n) s.bass(t, n, 0.2, 0.34);
  }
  s.kick(5.76, 1);
  s.bell(5.76, 1174.7, { v: 0.2, d: 1.4 });
  s.stab(5.76, [293.7, 370, 440, 587.3], { v: 0.3, d: 1.7 });
}
export default { seconds, build, sound };
