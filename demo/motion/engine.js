// Спільний рушій прикладів: сцена Three.js → світіння → розмиття руху з кількох підкадрів → готовий кадр.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export { THREE };
export const W = 1080,
  H = 1920,
  FPS = 30;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, k) => a + (b - a) * k;
export const span = (t, a, b) => clamp((t - a) / (b - a));
export const ease = {
  out: (k) => 1 - (1 - k) ** 3,
  outQuint: (k) => 1 - (1 - k) ** 5,
  in: (k) => k ** 3,
  inOut: (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2),
  back: (k, s = 1.8) => 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2,
  elastic: (k) =>
    k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-10 * k) * Math.sin(((k * 10 - 0.75) * 2 * Math.PI) / 3) + 1,
};
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Затухаюча тряска камери після удару в момент at. */
export function shake(t, at, power = 1, last = 0.6) {
  const k = t - at;
  if (k < 0 || k > last) return [0, 0, 0];
  const fall = (1 - k / last) ** 2 * power;
  return [Math.sin(k * 71) * fall, Math.sin(k * 93 + 1.3) * fall, Math.sin(k * 57 + 0.4) * fall];
}

export const picture = (src) =>
  new Promise((done, fail) => {
    const image = new Image();
    image.onload = () => done(image);
    image.onerror = () => fail(new Error(`no picture ${src}`));
    image.src = src;
  });
export function sheet(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  return canvas;
}
export function texture(source, { color = true, repeat } = {}) {
  const map = new THREE.CanvasTexture(source);
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(...repeat);
  }
  return map;
}
export function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
export function write(
  c,
  words,
  x,
  y,
  {
    font = 'Oswald',
    size = 60,
    weight = 700,
    color = '#fff',
    align = 'center',
    gap = 0,
    alpha = 1,
    base = 'alphabetic',
  } = {},
) {
  c.save();
  c.globalAlpha *= alpha;
  c.font = `${weight} ${size}px ${font}`;
  c.letterSpacing = `${gap}px`;
  c.textAlign = align;
  c.textBaseline = base;
  c.fillStyle = color;
  c.fillText(words, x + (align === 'center' ? gap / 2 : 0), y);
  c.restore();
}

/** Плаский виріз товару стає опуклим: можна трохи повертати й підсвічувати збоку. */
export function inflate(
  image,
  { height, roundness = 2, depth, glow = 0.62, rough = 0.55, metal = 0 },
) {
  const w = image.width,
    h = image.height;
  const canvas = sheet(w, h, (c) => c.drawImage(image, 0, 0));
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const rows = 180,
    cols = 72;
  const scale = height / h;
  const width = w * scale;
  const thick = depth ?? width / 2;
  const geometry = new THREE.PlaneGeometry(width, height, cols, rows);
  const edges = [];
  for (let y = 0; y < h; y++) {
    let l = -1,
      r = -1;
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 120) {
        if (l < 0) l = x;
        r = x;
      }
    edges.push([l, r]);
  }
  // Згладжуємо межі рядків, щоб тіло не рвалося на ручках і ремінцях.
  const smooth = edges.map((_, y) => {
    let l = 0,
      r = 0,
      n = 0;
    for (let d = -14; d <= 14; d++) {
      const e = edges[y + d];
      if (e && e[0] >= 0) {
        l += e[0];
        r += e[1];
        n++;
      }
    }
    return n ? [l / n, r / n] : [w / 2, w / 2];
  });
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = (pos.getX(i) / width + 0.5) * w;
    const py = clamp(Math.round((0.5 - pos.getY(i) / height) * h), 0, h - 1);
    const [l, r] = smooth[py];
    const half = Math.max(2, (r - l) / 2);
    const u = clamp((px - (l + r) / 2) / half, -1, 1);
    const v = clamp(Math.abs(py / h - 0.5) * 2, 0, 1);
    const across = (1 - Math.abs(u) ** roundness) ** (1 / roundness);
    const along = (1 - v ** 14) ** (1 / 6);
    pos.setZ(i, across * along * thick * Math.min(1, (half * 2 * scale) / width + 0.15));
  }
  geometry.computeVertexNormals();
  const map = texture(canvas);
  const material = new THREE.MeshPhysicalMaterial({
    map,
    emissiveMap: map,
    emissive: new THREE.Color(glow, glow, glow),
    color: new THREE.Color(0.55, 0.55, 0.55),
    roughness: rough,
    metalness: metal,
    transparent: true,
    alphaTest: 0.02,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData = { width, height };
  return mesh;
}

const quad = (fragment, uniforms, extra = {}) =>
  new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 at;\n${fragment}`,
      ...extra,
    }),
  );

export class Stage {
  constructor(canvas, sub) {
    this.sub = sub;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.ui = document.createElement('canvas');
    this.ui.width = W;
    this.ui.height = H;
    this.pen = this.ui.getContext('2d');
    this.uiMap = new THREE.CanvasTexture(this.ui);
    this.uiMap.colorSpace = THREE.SRGBColorSpace;
    this.uiMap.generateMipmaps = false;
    this.uiMap.minFilter = THREE.LinearFilter;
    this.sum = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false });
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.gather = quad(
      `uniform sampler2D hdr, ui; uniform float exposure, weight, tone;
       vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
       void main(){ vec3 c = texture2D(hdr, at).rgb * exposure; c = mix(min(c, vec3(1.)), aces(c * .8), tone);
         vec4 o = texture2D(ui, at); c = mix(c, o.rgb, o.a); gl_FragColor = vec4(c * weight, weight); }`,
      {
        hdr: { value: null },
        ui: { value: this.uiMap },
        exposure: { value: 1 },
        weight: { value: 1 },
        tone: { value: 1 },
      },
      {
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
        transparent: true,
      },
    );
    this.finish = quad(
      `uniform sampler2D sum; uniform float fringe, vignette, grain, flash, seed; uniform vec3 tint;
       float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
       vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
       void main(){ vec2 d = at - .5; float r = dot(d, d); vec2 s = d * r * fringe;
         vec3 c = vec3(texture2D(sum, at + s).r, texture2D(sum, at).g, texture2D(sum, at - s).b);
         c *= 1. - vignette * smoothstep(.12, .62, r * 1.25); c = mix(c, tint, flash);
         c = srgb(clamp(c, 0., 1.)); c += (hash(gl_FragCoord.xy + seed * 61.7) - .5) * grain; gl_FragColor = vec4(c, 1.); }`,
      {
        sum: { value: this.sum.texture },
        fringe: { value: 0 },
        vignette: { value: 0.3 },
        grain: { value: 0.03 },
        flash: { value: 0 },
        seed: { value: 0 },
        tint: { value: new THREE.Color(1, 1, 1) },
      },
    );
    this.pixels = new Uint8Array(W * H * 4);
  }
  room() {
    const maker = new THREE.PMREMGenerator(this.renderer);
    return maker.fromScene(new RoomEnvironment(), 0.03).texture;
  }
  async open(film) {
    this.film = await film.build(this);
    const { scene, camera, bloom = {} } = this.film;
    this.composer = new EffectComposer(
      this.renderer,
      new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }),
    );
    this.composer.renderToScreen = false;
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(W, H),
      bloom.strength ?? 0.6,
      bloom.radius ?? 0.6,
      bloom.threshold ?? 1,
    );
    this.composer.addPass(this.bloom);
  }
  frame(index, seconds) {
    const { renderer, film, pen } = this;
    const look = {
      fringe: 0.02,
      vignette: 0.3,
      grain: 0.03,
      flash: 0,
      exposure: 1,
      tone: 1,
      shutter: 0.55,
      ...film.look?.(index / FPS),
    };
    const sub = this.draft ? Math.min(this.sub, look.sub ?? this.sub) : (look.sub ?? this.sub);
    renderer.setRenderTarget(this.sum);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    for (let n = 0; n < sub; n++) {
      const t = Math.min(seconds, (index + ((n + 0.5) / sub - 0.5) * look.shutter) / FPS);
      film.draw(Math.max(0, t));
      // Порожній шар із текстом не вантажимо щоразу: це найдорожча частина підкадру.
      if (this.used !== false) pen.clearRect(0, 0, W, H);
      const used = film.overlay ? film.overlay(pen, Math.max(0, t)) !== false : false;
      if (used || this.used !== false) this.uiMap.needsUpdate = true;
      this.used = used;
      this.composer.render();
      const g = this.gather.material.uniforms;
      g.hdr.value = this.composer.readBuffer.texture;
      g.exposure.value = look.exposure;
      g.tone.value = look.tone;
      g.weight.value = 1 / sub;
      renderer.autoClear = false;
      renderer.setRenderTarget(this.sum);
      renderer.render(this.gather, this.flat);
      renderer.autoClear = true;
    }
    const f = this.finish.material.uniforms;
    for (const key of ['fringe', 'vignette', 'grain', 'flash']) f[key].value = look[key];
    if (look.tint) f.tint.value.set(...look.tint);
    f.seed.value = index % 97;
    renderer.setRenderTarget(null);
    renderer.render(this.finish, this.flat);
    const gl = renderer.getContext();
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, this.pixels);
    return this.pixels;
  }
}
