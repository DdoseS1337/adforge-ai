// «Барабан»: енергія ігрового автомата, але без ставок і шансів. Товар обирає людина.
import {
  clamp,
  ease,
  H,
  inflate,
  mix,
  picture,
  random,
  roundRect,
  shake,
  sheet,
  span,
  THREE,
  texture,
  W,
  write,
} from '../engine.js';

const seconds = 7.6;
const CREAM = '#fff4df';
const goods = [
  {
    name: 'mug',
    title: 'КРУЖКА',
    price: '790 ₴',
    from: '#ffd25a',
    to: '#f0a818',
    ink: '#4a2c00',
    tall: 5.7,
  },
  {
    name: 'bottle',
    title: 'ПЛЯШКА',
    price: '420 ₴',
    from: '#9fe0f7',
    to: '#4bb4dc',
    ink: '#04384c',
    tall: 5.7,
  },
  {
    name: 'backpack',
    title: 'РЮКЗАК',
    price: '2 450 ₴',
    from: '#1c9c85',
    to: '#0a5a50',
    ink: '#d6fff4',
    tall: 5.6,
  },
  {
    name: 'sneaker',
    title: 'КЕДИ',
    price: '2 990 ₴',
    from: '#ffa3bf',
    to: '#ee5f8c',
    ink: '#5a0a28',
    wide: 6.9,
  },
  {
    name: 'lantern',
    title: 'ЛІХТАР',
    price: '1 190 ₴',
    from: '#4a52c9',
    to: '#232868',
    ink: '#e4e6ff',
    tall: 5.7,
  },
];
// Рух барабана в картках: розгін до кедів, клац, а далі людина гортає сама.
const SPIN = 2.45,
  DRAG = 3.12,
  FLICK = 3.38,
  STOP = 4.06,
  TAP = 4.34,
  POP = 4.42;
function place(t) {
  if (t < SPIN) return 3 - 21 * (1 - t / SPIN) ** 2.35;
  if (t < DRAG) {
    const k = t - SPIN;
    return 3 + 0.13 * Math.exp(-8 * k) * Math.sin(27 * k);
  }
  if (t < FLICK) return mix(3, 2.5, ((t - DRAG) / (FLICK - DRAG)) ** 1.8);
  return 2.5 * (1 - span(t, FLICK, STOP)) ** 2.8;
}
const ticks = [];
for (let i = 1, last = Math.round(place(0)); i < seconds * 960; i++) {
  const now = Math.round(place(i / 960));
  if (now !== last) ticks.push(i / 960);
  last = now;
}

function rounded(shape, x, y, w, h, r) {
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  shape.lineTo(x + w, y + h - r);
  shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  shape.lineTo(x + r, y + h);
  shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}

async function build(stage) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#12020a');
  const camera = new THREE.PerspectiveCamera(32, W / H, 1, 100);
  const far = 9.6 / Math.tan((16 * Math.PI) / 180);
  const env = stage.room();
  scene.environment = env;
  scene.environmentIntensity = 0.42;
  const key = new THREE.DirectionalLight('#fff0d8', 1.5);
  key.position.set(-14, 9, 16);
  scene.add(key);
  const warm = new THREE.PointLight('#ffb04a', 14, 30, 1.6);
  warm.position.set(0, 3.2, 6);
  scene.add(warm);

  // Барабан
  const CY = 0.3,
    R = 9.5,
    CARD = 6.6,
    STEP = (CARD + 0.32) / R;
  const machine = new THREE.Group();
  scene.add(machine);
  const drum = new THREE.Group();
  drum.position.set(0, CY, -R);
  machine.add(drum);
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(R - 0.12, R - 0.12, 9.6, 96, 1, true),
    new THREE.MeshStandardMaterial({ color: '#1a0710', roughness: 0.5, metalness: 0.4 }),
  );
  core.rotation.z = Math.PI / 2;
  drum.add(core);
  const pictures = Object.fromEntries(
    await Promise.all(goods.map(async (g) => [g.name, await picture(`/assets/${g.name}.png`)])),
  );
  const cards = goods.map((g) => {
    const image = pictures[g.name];
    const ratio = image.width / image.height;
    const h = g.tall ?? g.wide / ratio,
      w = h * ratio;
    const S = 160;
    const art = sheet(8.7 * S, CARD * S, (c, cw, ch) => {
      const fill = c.createRadialGradient(cw / 2, ch * 0.42, 60, cw / 2, ch * 0.5, cw * 0.62);
      fill.addColorStop(0, g.from);
      fill.addColorStop(1, g.to);
      c.fillStyle = fill;
      roundRect(c, 0, 0, cw, ch, 60);
      c.fill();
      c.save();
      c.clip();
      write(c, g.title, cw / 2, ch * 0.72, {
        size: g.title.length > 5 ? 430 : 520,
        color: g.ink,
        alpha: 0.13,
        gap: 4,
      });
      c.filter = 'blur(26px) brightness(0)';
      c.globalAlpha = 0.42;
      c.drawImage(image, cw / 2 - (w * S) / 2 + 34, ch / 2 - (h * S) / 2 + 46, w * S, h * S);
      c.restore();
      write(c, g.title, 64, ch - 62, { size: 84, color: g.ink, align: 'left', gap: 2 });
      write(c, g.price, cw - 64, ch - 62, { size: 84, color: g.ink, align: 'right' });
      c.lineWidth = 10;
      c.strokeStyle = 'rgba(255,255,255,.35)';
      roundRect(c, 8, 8, cw - 16, ch - 16, 54);
      c.stroke();
    });
    const plate = new THREE.PlaneGeometry(8.7, CARD, 1, 28);
    const p = plate.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getY(i) / R;
      p.setY(i, Math.sin(a) * R);
      p.setZ(i, Math.cos(a) * R);
    }
    plate.computeVertexNormals();
    const group = new THREE.Group();
    group.add(
      new THREE.Mesh(
        plate,
        new THREE.MeshPhysicalMaterial({
          map: texture(art),
          transparent: true,
          roughness: 0.6,
          clearcoat: 0.25,
          clearcoatRoughness: 0.35,
          envMapIntensity: 0.8,
        }),
      ),
    );
    const item = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: texture(image),
        transparent: true,
        color: new THREE.Color(1.02, 1.02, 1.02),
      }),
    );
    item.position.z = R + 0.42;
    group.add(item);
    drum.add(group);
    return { group, item };
  });

  // Корпус
  const red = new THREE.MeshPhysicalMaterial({
    color: '#a50d22',
    roughness: 0.38,
    metalness: 0.1,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.6,
  });
  const enamel = new THREE.MeshPhysicalMaterial({
    color: '#9c0b1f',
    roughness: 0.62,
    metalness: 0.05,
    clearcoat: 0.18,
    clearcoatRoughness: 0.5,
    envMapIntensity: 0.42,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: '#e0a13a',
    roughness: 0.26,
    metalness: 1,
    envMapIntensity: 1.25,
  });
  const X = 4.42,
    TOP = 5.1,
    LOW = -4.5;
  const face = rounded(new THREE.Shape(), -7, -12, 14, 24, 0.4);
  face.holes.push(rounded(new THREE.Path(), -X, LOW, X * 2, TOP - LOW, 0.6));
  const front = new THREE.Mesh(
    new THREE.ExtrudeGeometry(face, {
      depth: 0.6,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.14,
      bevelSegments: 6,
      curveSegments: 20,
    }),
    enamel,
  );
  front.position.z = 0.75;
  machine.add(front);
  const rim = rounded(new THREE.Shape(), -X - 0.2, LOW - 0.2, X * 2 + 0.4, TOP - LOW + 0.4, 0.78);
  rim.holes.push(
    rounded(new THREE.Path(), -X + 0.06, LOW + 0.06, X * 2 - 0.12, TOP - LOW - 0.12, 0.55),
  );
  const trim = new THREE.Mesh(
    new THREE.ExtrudeGeometry(rim, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.06,
      bevelSegments: 5,
      curveSegments: 20,
    }),
    gold,
  );
  trim.position.z = 1.45;
  machine.add(trim);
  for (let i = 0; i < 17; i++)
    for (const [y, tall] of [
      [-8.6, 6],
      [9.7, 3.6],
    ]) {
      const rib = new THREE.Mesh(
        new THREE.CapsuleGeometry(i % 2 ? 0.09 : 0.27, tall, 6, 18),
        i % 2 ? gold : red,
      );
      rib.position.set((i - 8) * 0.68, y, 1.5);
      machine.add(rib);
    }
  // Лампочки біжать навколо вікна
  const spots = [];
  {
    const ox = X + 0.52,
      oy0 = LOW - 0.52,
      oy1 = TOP + 0.52,
      n1 = 10,
      n2 = 12;
    for (let i = 0; i < n1; i++) spots.push([mix(-ox, ox, i / n1), oy1]);
    for (let i = 0; i < n2; i++) spots.push([ox, mix(oy1, oy0, i / n2)]);
    for (let i = 0; i < n1; i++) spots.push([mix(ox, -ox, i / n1), oy0]);
    for (let i = 0; i < n2; i++) spots.push([-ox, mix(oy0, oy1, i / n2)]);
  }
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.155, 20, 14),
    new THREE.MeshBasicMaterial(),
    spots.length,
  );
  spots.forEach(([x, y], i) => {
    bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, 1.62));
    bulbs.setColorAt(i, new THREE.Color(1, 1, 1));
  });
  machine.add(bulbs);
  // Стрілки з боків підскакують на кожній картці
  const arrow = new THREE.Shape();
  arrow.moveTo(0, 0.62);
  arrow.lineTo(0.95, 0);
  arrow.lineTo(0, -0.62);
  arrow.closePath();
  const pointers = [-1, 1].map((side) => {
    const m = new THREE.Mesh(
      new THREE.ExtrudeGeometry(arrow, {
        depth: 0.25,
        bevelEnabled: true,
        bevelThickness: 0.09,
        bevelSize: 0.08,
        bevelSegments: 4,
      }),
      gold,
    );
    m.position.set(side * 5.02, CY, 1.75);
    m.scale.x = -side;
    machine.add(m);
    return m;
  });
  // Табло
  const board = sheet(1500, 300, (c, w, h) => {
    c.fillStyle = '#17030a';
    roundRect(c, 0, 0, w, h, 70);
    c.fill();
    c.lineWidth = 14;
    c.strokeStyle = '#d99a35';
    roundRect(c, 9, 9, w - 18, h - 18, 62);
    c.stroke();
  });
  const sign = new THREE.Group();
  sign.position.set(0, 6.72, 2.05);
  machine.add(sign);
  machine.position.y = -0.7;
  sign.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 1.72),
      new THREE.MeshBasicMaterial({ map: texture(board), transparent: true }),
    ),
  );
  const lines = ['ЩО ВИПАДЕ?', 'НЕ ТЕ?', 'ГОРТАЙ ДАЛІ'].map((words) =>
    texture(
      sheet(1500, 300, (c, w, h) => write(c, words, w / 2, h * 0.775, { size: 200, gap: 10 })),
    ),
  );
  const letters = new THREE.Mesh(
    new THREE.PlaneGeometry(8.6, 1.72),
    new THREE.MeshBasicMaterial({
      map: lines[0],
      transparent: true,
      color: new THREE.Color(1.5, 1.02, 0.3),
    }),
  );
  letters.position.z = 0.05;
  sign.add(letters);
  // Відблиск скла
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(X * 2, TOP - LOW),
    new THREE.MeshBasicMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.5,
      map: texture(
        sheet(512, 560, (c) => {
          const g = c.createLinearGradient(0, 0, 512, 420);
          g.addColorStop(0.1, '#000');
          g.addColorStop(0.22, '#2b2b2b');
          g.addColorStop(0.34, '#1a1a1a');
          g.addColorStop(0.36, '#000');
          g.addColorStop(0.42, '#141414');
          g.addColorStop(0.5, '#000');
          c.fillStyle = g;
          c.fillRect(0, 0, 512, 560);
        }),
      ),
    }),
  );
  glass.position.set(0, (TOP + LOW) / 2, 1.0);
  machine.add(glass);
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(X * 2, TOP - LOW),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: texture(
        sheet(16, 512, (c) => {
          const g = c.createLinearGradient(0, 0, 0, 512);
          g.addColorStop(0, 'rgba(10,0,6,.92)');
          g.addColorStop(0.2, 'rgba(10,0,6,0)');
          g.addColorStop(0.8, 'rgba(10,0,6,0)');
          g.addColorStop(1, 'rgba(10,0,6,.92)');
          c.fillStyle = g;
          c.fillRect(0, 0, 16, 512);
        }),
      ),
    }),
  );
  shade.position.set(0, (TOP + LOW) / 2, 0.98);
  machine.add(shade);

  // Палець
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.56, 48),
    new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, color: '#ffffff' }),
  );
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.64, 64),
    new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, color: '#ffffff' }),
  );
  dot.renderOrder = ring.renderOrder = 20;
  scene.add(dot, ring);

  // Фінал: промені, кружка, конфеті, цінник
  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 30),
    new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      uniforms: { turn: { value: 0 }, wide: { value: 0 }, beat: { value: 0 } },
      vertexShader:
        'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 p; uniform float turn, wide, beat; void main(){ vec2 q = p - vec2(0., -.2); float r = length(q); if (r > wide) discard;
      float a = atan(q.y, q.x) / 6.28318 * 14. + turn; float s = abs(fract(a) - .5) * 2.; float w = fwidth(a) * 2.2; float k = smoothstep(.5 - w, .5 + w, s);
      vec3 one = vec3(.86, .085, .035), two = vec3(1., .2, .045); vec3 c = mix(one, two, k); c = mix(c, vec3(1., .52, .16), exp(-r * .30) * (.8 + beat * .5)); c *= 1. - smoothstep(5., 13., r) * .55;
      float edge = smoothstep(wide - .5, wide - .1, r); c = mix(c, vec3(1., .93, .75), edge * step(wide, 13.)); gl_FragColor = vec4(c, 1.); }`,
    }),
  );
  rays.position.z = 3;
  rays.renderOrder = 10;
  scene.add(rays);
  const zoom = (z) => (far - z) / far;
  const hero = new THREE.Group();
  scene.add(hero);
  const mug = inflate(pictures.mug, {
    height: 8.3 * zoom(5),
    roundness: 2.05,
    glow: 0.7,
    rough: 0.35,
  });
  mug.renderOrder = 14;
  mug.material.envMapIntensity = 0.9;
  hero.add(mug);
  hero.position.set(0, -0.28, 5);
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthTest: false,
      map: texture(
        sheet(512, 680, (c) => {
          c.filter = 'blur(46px)';
          c.fillStyle = 'rgba(70,0,0,.75)';
          c.beginPath();
          c.ellipse(262, 360, 92, 235, 0, 0, 7);
          c.fill();
        }),
      ),
    }),
  );
  halo.renderOrder = 12;
  halo.position.set(0.25, -0.75, 4.2);
  scene.add(halo);
  const star = sheet(620, 620, (c, w) => {
    c.translate(w / 2, w / 2);
    c.shadowColor = 'rgba(80,0,0,.55)';
    c.shadowBlur = 26;
    c.shadowOffsetY = 14;
    c.beginPath();
    for (let i = 0; i < 40; i++) {
      const r = i % 2 ? 250 : 282;
      const a = (i / 40) * Math.PI * 2;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fillStyle = '#fff4df';
    c.fill();
    c.shadowColor = 'transparent';
    c.lineWidth = 7;
    c.strokeStyle = '#d3121f';
    c.beginPath();
    c.arc(0, 0, 222, 0, 7);
    c.stroke();
    write(c, '790 ₴', 0, 62, { size: 172, color: '#c10d1c' });
  });
  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(3.15, 3.15),
    new THREE.MeshBasicMaterial({ map: texture(star), transparent: true, depthTest: false }),
  );
  badge.renderOrder = 18;
  scene.add(badge);
  const roll = random(21),
    papers = 190;
  const confetti = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.26, 0.4),
    new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.7,
      transparent: true,
    }),
    papers,
  );
  const bits = Array.from({ length: papers }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    confetti.setColorAt(
      i,
      new THREE.Color(['#ffcf3f', '#efe0c4', '#2f8f5b', '#ff7ba2', '#58c4e8'][i % 5]),
    );
    const up = 0.72 + roll() * 0.62;
    return {
      x: side * (5.6 + roll()),
      y: -6 - roll() * 3,
      z: i % 11 ? 3.3 + roll() * 1.1 : 6.4 + roll() * 3,
      vx: -side * (7 + roll() * 17),
      vy: 34 * up,
      vz: (roll() - 0.5) * 6,
      s: 0.7 + roll() * 0.9,
      a: roll() * 6,
      b: roll() * 6,
      wa: 5 + roll() * 9,
      wb: 4 + roll() * 8,
      late: roll() * 0.1,
    };
  });
  confetti.renderOrder = 13;
  confetti.frustumCulled = false;
  scene.add(confetti);
  const box = new THREE.Object3D();

  function draw(t) {
    const c = place(t);
    const middle = Math.round(c);
    for (let s = -2; s <= 2; s++) {
      const i = middle + s;
      const card = cards[((i % 5) + 5) % 5];
      card.group.rotation.x = -(i - c) * STEP;
    }
    const last = ticks.filter((x) => x <= t).at(-1) ?? -1;
    const kick = Math.exp(-(t - last) * 22) * 0.24;
    pointers[0].position.x = -5.02 - kick;
    pointers[1].position.x = 5.02 + kick;
    const speed = Math.abs(place(t + 0.004) - place(t - 0.004)) / 0.008;
    const settled = t > SPIN && t < DRAG;
    spots.forEach((_, i) => {
      const run = 0.5 + 0.5 * Math.cos((i / 4) * Math.PI * 2 - t * 15);
      const on = settled ? (Math.sin((t - SPIN) * 24) > 0 ? 0.25 : 0.06) : run ** 3;
      box.color ??= new THREE.Color();
      box.color.setRGB(0.6 + on * 3.4, 0.32 + on * 2.2, 0.08 + on * 0.8);
      bulbs.setColorAt(i, box.color);
    });
    bulbs.instanceColor.needsUpdate = true;
    warm.intensity = 5 + 2.5 * Math.sin(t * 15);
    const flips = [2.62, 3.2];
    const at = flips.filter((x) => t >= x).length;
    letters.material.map = lines[at];
    const near = Math.min(...flips.map((x) => Math.abs(t - x)));
    sign.scale.y = near < 0.09 ? Math.max(0.04, near / 0.09) : 1;
    const bump = shake(t, 0, 0, 1);
    const [sx, sy] = shake(t, SPIN, 0.1, 0.3);
    const [px, py] = shake(t, POP + 0.04, 0.34, 0.5);
    const [bx, by] = shake(t, 5.42, 0.16, 0.35);
    const hum = clamp(speed / 20) * 0.035;
    const push = ease.inOut(span(t, 0, SPIN)) * 1.6;
    camera.position.set(
      sx + px + bx + bump[0] + Math.sin(t * 83) * hum,
      sy + py + by + Math.cos(t * 97) * hum,
      far - push * (1 - span(t, POP, POP + 0.02)),
    );
    camera.lookAt(camera.position.x * 0.4, camera.position.y * 0.4, 0);
    // Палець: тягне вгору, потім торкається
    const drag = span(t, DRAG, FLICK + 0.05),
      seen = span(t, 2.94, 3.06) * (1 - span(t, 3.42, 3.54));
    const second = span(t, 4.12, 4.2) * (1 - span(t, POP, POP + 0.06));
    const press =
      t < 4
        ? 1.35 - 0.35 * ease.out(span(t, 2.94, DRAG))
        : 1.35 - 0.45 * ease.out(span(t, 4.14, TAP));
    dot.position.set(t < 4 ? 1.7 : 0.95, t < 4 ? mix(-2.5, 2.4, drag ** 1.5) : -2.3, 2.4);
    ring.position.copy(dot.position);
    dot.scale.setScalar(press);
    dot.material.opacity = 0.5 * (seen + second);
    const wave = span(t, TAP, TAP + 0.16);
    ring.scale.setScalar(press * (1 + wave * 1.4));
    ring.material.opacity = (seen + second) * (1 - wave);
    // Фінал
    const open = span(t, POP, POP + 0.24);
    rays.visible = open > 0;
    rays.material.uniforms.wide.value = open >= 1 ? 40 : ease.in(open) * 13 + open * 1.2;
    rays.material.uniforms.turn.value = t * 0.42;
    const beatAt = (t - POP) / 0.5;
    rays.material.uniforms.beat.value = Math.exp(-(beatAt - Math.floor(beatAt)) * 5);
    const born = span(t, POP, POP + 0.75);
    hero.visible = halo.visible = born > 0;
    machine.visible = open < 1;
    const size = 0.55 + 0.45 * ease.elastic(born) + 0.012 * rays.material.uniforms.beat.value;
    hero.scale.setScalar(size);
    halo.material.opacity = born;
    const calm = Math.exp(-(t - POP) * 2.2);
    hero.rotation.set(
      0.05 * Math.sin(t * 1.7),
      -0.9 * calm * Math.cos((t - POP) * 9) + 0.24 * Math.sin((t - POP) * 1.5),
      0.13 * calm * Math.sin((t - POP) * 11) - 0.05,
    );
    hero.position.y = -0.62 + 0.12 * Math.sin((t - POP) * 2.1);
    const slam = span(t, 5.3, 5.46);
    badge.visible = slam > 0;
    badge.position.set(2.5, -0.3, 6);
    badge.scale.setScalar(
      mix(2.6, 1, ease.out(slam)) *
        (1 + 0.05 * Math.exp(-(t - 5.46) * 6) * Math.sin((t - 5.46) * 30) * (t > 5.46 ? 1 : 0)),
    );
    badge.material.opacity = clamp(slam * 3);
    badge.rotation.z = 0.2 + 0.04 * Math.sin(t * 2.4);
    confetti.visible = t > POP;
    bits.forEach((b, i) => {
      const k = Math.max(0, t - POP - b.late),
        drag2 = 2.1,
        e = (1 - Math.exp(-drag2 * k)) / drag2;
      box.position.set(
        b.x + b.vx * e + Math.sin(k * 3 + b.a) * 0.25,
        b.y + b.vy * e - (9.5 / drag2) * (k - e),
        b.z + b.vz * e,
      );
      box.rotation.set(b.a + k * b.wa, b.b + k * b.wb, b.a);
      box.scale.setScalar(k > 0 ? b.s : 0);
      box.updateMatrix();
      confetti.setMatrixAt(i, box.matrix);
    });
    confetti.instanceMatrix.needsUpdate = true;
  }

  const words = [
    ['ОБИРАЄШ', 4.62, 0],
    ['ТИ,', 4.8, 0],
    ['А НЕ', 5.0, 1],
    ['ВИПАДОК', 5.12, 1],
  ];
  function overlay(c, t) {
    if (t < 4.6) return false;
    c.font = '700 150px Oswald';
    c.letterSpacing = '2px';
    const gap = 38;
    const rows = [0, 1].map((row) =>
      words
        .filter((w) => w[2] === row)
        .map((w) => ({ words: w[0], at: w[1], wide: c.measureText(w[0]).width })),
    );
    rows.forEach((row, r) => {
      const all = row.reduce((s, w) => s + w.wide, 0) + gap * (row.length - 1);
      let x = W / 2 - all / 2;
      const y = 408 + r * 158;
      for (const w of row) {
        const k = span(t, w.at, w.at + 0.13);
        if (k > 0) {
          c.save();
          c.translate(x + w.wide / 2, y - 55);
          const s = mix(1.9, 1, ease.out(k));
          c.scale(s, s);
          c.shadowColor = 'rgba(70,0,0,.55)';
          c.shadowBlur = 24;
          c.shadowOffsetY = 8;
          write(c, w.words, 0, 55, {
            size: 150,
            gap: 2,
            alpha: clamp(k * 2),
            color: w.words === 'ТИ,' ? '#ffe14d' : CREAM,
          });
          c.restore();
        }
        x += w.wide + gap;
      }
    });
    const k = ease.out(span(t, 5.62, 5.95));
    if (k > 0) {
      c.save();
      c.translate(mix(-60, 0, k), 0);
      c.shadowColor = 'rgba(70,0,0,.5)';
      c.shadowBlur = 16;
      write(c, 'ТЕРМО-', 84, 948, { size: 62, align: 'left', alpha: k, color: CREAM, gap: 1 });
      write(c, 'КРУЖКА', 84, 1018, { size: 62, align: 'left', alpha: k, color: CREAM, gap: 1 });
      write(c, 'Лісова Кружка', 84, 1072, {
        font: 'Onest Variable',
        size: 33,
        weight: 600,
        align: 'left',
        alpha: k * 0.95,
        color: CREAM,
      });
      c.restore();
    }
  }
  const look = (t) => ({
    fringe: 0.012 + 0.12 * Math.exp(-Math.max(0, t - POP) * 9) * (t > POP ? 1 : 0),
    vignette: t < POP ? 0.42 : 0.16,
    grain: 0.022,
    flash: t > POP - 0.01 ? 0.85 * Math.exp(-(t - POP) * 20) : 0,
    tint: [1, 0.93, 0.78],
    shutter: t < SPIN ? 0.85 : 0.55,
    sub: t < 1.7 ? 28 : t < SPIN ? 16 : t > POP - 0.04 && t < POP + 0.35 ? 24 : 10,
    exposure: 1.05,
  });
  return {
    scene,
    camera,
    draw,
    overlay,
    look,
    bloom: { strength: 0.36, radius: 0.5, threshold: 1.25 },
  };
}

function sound(s) {
  s.hum(0, SPIN, { f: 62, v: 0.22 });
  // Поки крутиться: біт, що підіймається, і дріб перед зупинкою
  [65.4, 65.4, 77.8, 87.3, 98, 98, 116.5, 123.5].forEach((f, i) => {
    const t = 0.05 + i * 0.3;
    s.kick(t, 0.75);
    s.bass(t + 0.15, f, 0.11, 0.42);
    s.bass(t + 0.225, f * 2, 0.06, 0.22);
    s.hat(t + 0.15, 0.16);
    s.hat(t + 0.225, 0.08);
    if (i % 2) s.clap(t, 0.24);
  });
  for (let t = 1.25, i = 0; t < SPIN - 0.03; t += 0.075, i++)
    s.hiss(t, { f: 2100, q: 0.8, d: 0.05, v: 0.06 + 0.02 * i, room: 0.12 });
  s.whoosh(0, 0.7, { v: 0.22, from: 900, to: 2400, end: 700 });
  ticks.forEach((t, i) => {
    const gap = t - (ticks[i - 1] ?? t - 0.05);
    s.tick(t, { f: 1500 + clamp(gap / 0.3) * 900, v: 0.2 + clamp(gap / 0.2) * 0.2 });
  });
  s.kick(SPIN + 0.01, 0.8);
  s.tone(2.64, { type: 'triangle', f: 330, f2: 311, d: 0.18, v: 0.42 });
  s.tone(2.8, { type: 'triangle', f: 247, f2: 220, d: 0.34, v: 0.42 });
  s.whoosh(DRAG, 0.5, { v: 0.5, from: 500, to: 3200, end: 900 });
  s.bell(STOP, 1318, { v: 0.3, d: 0.6 });
  s.kick(STOP, 0.8);
  s.tone(TAP, { f: 620, f2: 1250, bend: 0.05, d: 0.07, v: 0.35 });
  s.riser(3.5, POP - 3.5, 0.26);
  s.boom(POP + 0.03, 1);
  s.stab(POP + 0.03, [261.6, 329.6, 392, 523.3], { v: 0.34, d: 0.8, bright: 5200 });
  for (let i = 0; i < 14; i++)
    s.bell(POP + 0.1 + i * 0.055, 1568 * 2 ** ([0, 4, 7, 12, 16][i % 5] / 12), {
      v: 0.05,
      d: 0.5,
      pan: i % 2 ? 0.6 : -0.6,
    });
  for (const t of [4.62, 4.8, 5.0, 5.12])
    s.hiss(t + 0.1, { type: 'lowpass', f: 2600, f2: 300, d: 0.12, v: 0.4 });
  s.kick(5.45, 1);
  s.clap(5.45, 0.4);
  const line = [130.8, 130.8, 174.6, 196, 130.8, 130.8];
  for (let i = 0; i < 6; i++) {
    const t = POP + 0.03 + i * 0.5;
    if (t > 7.2) break;
    s.kick(t, 0.8);
    s.hat(t + 0.25, 0.14);
    s.hat(t + 0.375, 0.07);
    if (i % 2) s.clap(t, 0.26);
    s.bass(t + 0.25, line[i] / 2, 0.18, 0.36);
    s.bass(t + 0.375, line[i] / 2, 0.1, 0.26);
  }
  s.stab(POP + 1.03, [349.2, 440, 523.3], { v: 0.2, d: 0.35 });
  s.stab(POP + 1.53, [392, 493.9, 587.3], { v: 0.2, d: 0.35 });
  s.stab(POP + 2.03, [261.6, 329.6, 392, 523.3], { v: 0.28, d: 1 });
}
export default { seconds, build, sound };
