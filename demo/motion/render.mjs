// node render.mjs <scene> pick 0,0.5,1 [cell] | node render.mjs <scene> film [sub]
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';

const here = import.meta.dirname;
const project = join(here, '../..');
const sharp = createRequire(join(project, 'package.json'))('sharp');
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const browser =
  process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
mkdirSync(join(here, 'out'), { recursive: true });
const [scene, mode = 'pick', a = '0,1,2', b] = process.argv.slice(2);
const W = 1080,
  H = 1920;
const port = 8300 + (process.pid % 500),
  debug = 9400 + (process.pid % 500);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
const picks = [];
let encoder;
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (req.method === 'POST') {
    const parts = [];
    req.on('data', (d) => parts.push(d));
    req.on('end', () => {
      const body = Buffer.concat(parts);
      const [, , kind, n] = path.split('/');
      if (kind === 'pick') picks[+n] = body;
      if (kind === 'sound') writeFileSync(join(here, 'out', `${scene}.wav`), body);
      if (kind === 'film') {
        const ok = encoder.stdin.write(body);
        if (!ok) return void encoder.stdin.once('drain', () => res.end('ok'));
      }
      res.end('ok');
    });
    return;
  }
  const file = path.startsWith('/font/')
    ? join(project, 'node_modules/@fontsource', path.slice(6))
    : path.startsWith('/fontv/')
      ? join(project, 'node_modules/@fontsource-variable', path.slice(7))
      : join(here, path);
  if (!existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
  res.writeHead(200, {
    'content-type': types[extname(file)] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1');
const profile = join(here, `profile-${process.pid}`);
const edge = spawn(
  browser,
  [
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
    '--force-high-performance-gpu',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${debug}`,
    '--remote-allow-origins=*',
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tab;
for (let i = 0; i < 60 && !tab; i++) {
  try {
    tab = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find(
      (t) => t.type === 'page',
    );
  } catch {}
  if (!tab) await sleep(200);
}
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => {
  ws.onopen = r;
});
let id = 0;
const wait = new Map();
const errors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (wait.has(m.id)) {
    wait.get(m.id)(m);
    wait.delete(m.id);
  }
  if (m.method === 'Runtime.exceptionThrown')
    errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
    errors.push(m.params.args.map((x) => x.value ?? x.description).join(' '));
};
const send = (method, params = {}) =>
  new Promise((r) => {
    wait.set(++id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const m = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (m.result?.exceptionDetails)
    throw new Error(m.result.exceptionDetails.exception?.description ?? 'page error');
  return m.result?.result?.value;
};
let failed = false;
try {
  await send('Runtime.enable');
  const started = Date.now();
  await send('Page.navigate', {
    url: `http://127.0.0.1:${port}/player.html?scene=${scene}&sub=${mode === 'film' ? (a === '0,1,2' ? 12 : a) : '8&draft'}`,
  });
  for (let i = 0; i < 150 && !(await evaluate('window.ready === true')); i++) {
    if (errors.length && i > 20) break;
    await sleep(200);
  }
  if (!(await evaluate('window.ready === true'))) throw new Error('scene did not open');
  if (mode === 'voice') {
    // Лише звук: картинку беремо готову
    await evaluate('window.voice()');
    const wav = join(here, 'out', `${scene}.wav`),
      film = join(here, 'out', `${scene}.mp4`),
      done = join(here, 'out', `${scene}-final.mp4`);
    const run = (args) =>
      new Promise((r) => {
        let text = '';
        const p = spawn(ffmpeg, args);
        p.stderr.on('data', (d) => {
          text += d;
        });
        p.on('close', (code) => r({ code, text }));
      });
    const heard = await run([
      '-hide_banner',
      '-i',
      wav,
      '-af',
      'ebur128=peak=true',
      '-f',
      'null',
      '-',
    ]);
    const loud = Number(
      /I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(
        heard.text.slice(heard.text.lastIndexOf('Summary')),
      )?.[1],
    );
    const made = await run([
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      film,
      '-i',
      wav,
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-c:v',
      'copy',
      '-af',
      `volume=${(-14 - loud).toFixed(2)}dB,alimiter=limit=0.82:level=false:attack=2:release=60,aresample=48000`,
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-shortest',
      '-movflags',
      '+faststart',
      done,
    ]);
    console.log(`${scene}: was ${loud} LUFS, ffmpeg ${made.code} ${made.text.slice(0, 300)}`);
  } else if (mode === 'pick') {
    const times = a.split(',').map(Number);
    await evaluate(`window.pick(${JSON.stringify(times)})`);
    const cell = Number(b ?? 360),
      tall = Math.round((cell * H) / W),
      cols = Math.min(times.length, Math.floor(2160 / cell));
    const tiles = [];
    for (const [i, raw] of picks.entries()) {
      const small = await sharp(raw, { raw: { width: W, height: H, channels: 4 } })
        .removeAlpha()
        .raw()
        .toBuffer();
      const tile = await sharp(small, { raw: { width: W, height: H, channels: 3 } })
        .flip()
        .resize(cell, tall)
        .png()
        .toBuffer();
      tiles.push({
        input: tile,
        left: (i % cols) * (cell + 8),
        top: Math.floor(i / cols) * (tall + 8),
      });
    }
    await sharp({
      create: {
        width: cols * (cell + 8) - 8,
        height: Math.ceil(times.length / cols) * (tall + 8) - 8,
        channels: 3,
        background: '#444',
      },
    })
      .composite(tiles)
      .jpeg({ quality: 88 })
      .toFile(join(here, 'out', `${scene}-pick.jpg`));
  } else {
    await evaluate('window.voice()');
    const target = join(here, 'out', `${scene}.mp4`);
    encoder = spawn(
      ffmpeg,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        '-s',
        `${W}x${H}`,
        '-r',
        '30',
        '-i',
        'pipe:0',
        '-i',
        join(here, 'out', `${scene}.wav`),
        '-vf',
        'vflip,scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
        '-af',
        'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000',
        '-c:v',
        'libx264',
        '-preset',
        'slow',
        '-crf',
        '19',
        '-g',
        '30',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        target,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    );
    const frames = await evaluate('window.run()');
    encoder.stdin.end();
    const code = await new Promise((r) => encoder.on('close', r));
    console.log(
      `${scene}: ${frames} frames, ffmpeg ${code}, ${(statSync(target).size / 1e6).toFixed(1)} MB`,
    );
  }
  console.log(
    `gpu: ${await evaluate('window.gpu')} · ${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
} catch (error) {
  failed = true;
  console.log('FAILED', String(error).slice(0, 1500));
}
if (errors.length) console.log('page:', [...new Set(errors)].slice(0, 6).join('\n').slice(0, 1800));
await Promise.race([send('Browser.close'), sleep(800)]);
await sleep(300);
edge.kill();
server.close();
server.closeAllConnections();
for (let i = 0; i < 8; i++) {
  try {
    rmSync(profile, { recursive: true, force: true });
    break;
  } catch {
    await sleep(250);
  }
}
process.exit(failed ? 1 : 0);
