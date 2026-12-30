import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

/**
 * Орендований сервер із відеокартою, який малює для студії.
 *
 *   npm run gpu -- up           показати, що й за скільки орендуємо
 *   npm run gpu -- up --yes     орендувати, поставити ComfyUI з моделями й підʼєднатися
 *   npm run gpu -- connect      підʼєднатися знову, якщо звʼязок обірвався
 *   npm run gpu -- status       що орендовано і скільки вже коштує
 *   npm run gpu -- down         видалити
 *
 * Час видалення йде в самому замовленні, тож сервер зникне, навіть якщо цей компʼютер вимкнено.
 * Видаляє його Spheron: коли лежить він сам, таймер спізнюється, а `down` пробує, доки не вийде.
 * Орендує офіційна програма Spheron: npm i -g @spheron/cli, далі spheron login.
 */

const HOME = path.resolve('data/gpu');
const STATE = path.join(HOME, 'server.json');
/** Тут студія бачить ComfyUI. */
const ADDRESS = 'http://127.0.0.1:8189';

class Problem extends Error {}
/** Spheron мовчить. Це минеться, але орендований сервер тим часом працює й коштує грошей. */
class Outage extends Problem {}

type Offer = {
  offerId: string;
  provider: string;
  price: number;
  available: boolean;
  gpuCount: number;
  instanceType: string;
  clusters: string[];
  os_options: string[];
};
type Server = {
  id: string;
  status: string;
  ipAddress?: string | null;
  sshUser?: string | null;
  user?: string | null;
  sshPort?: number | null;
  totalCost?: number | null;
  hourlyRate?: number | null;
  failureReason?: string | null;
  timers?: { terminateAt?: { fireAt?: string } } | null;
};
type State = {
  id: string;
  usdPerHour: number;
  /** Коли сервер видалить себе сам. */
  ends: string;
  login?: string;
  port?: number;
  tunnel?: number | null;
};

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    hours: { type: 'string', default: '1' },
    gpu: { type: 'string', default: 'RTXPRO6000_PCIE' },
    /** Дорожче за стільки доларів на годину не беремо. */
    top: { type: 'string', default: '2.5' },
    yes: { type: 'boolean', default: false },
    /** Не видаляти сервер, якщо встановити не вийшло. */
    keep: { type: 'boolean', default: false },
  },
});

function run(program: string, args: string[], input = ''): Promise<string> {
  return new Promise((done, fail) => {
    const child = spawn(program, args, { windowsHide: true });
    const [out, err]: [Buffer[], Buffer[]] = [[], []];
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => err.push(chunk));
    child.stdin.on('error', () => {});
    child.on('error', fail);
    child.on('close', (code) => {
      const said = Buffer.concat(out).toString();
      if (code === 0) done(said);
      else fail(new Problem(Buffer.concat(err).toString().trim() || said.trim() || `код ${code}`));
    });
    child.stdin.end(input);
  });
}

async function spheron<T>(...args: string[]): Promise<T> {
  // На Windows обгортка npm псує лапки в аргументах, тому запускаємо сам файл програми.
  const file = path.join(
    process.env.APPDATA ?? '',
    'npm/node_modules/@spheron/cli/dist/spheron.js',
  );
  const direct = process.platform === 'win32' && existsSync(file);
  const said = await run(direct ? process.execPath : 'spheron', [
    ...(direct ? [file] : []),
    ...args,
    '--json',
  ]).catch((error) => {
    throw error instanceof Problem ? refusalOf(error.message) : error;
  });
  return JSON.parse(said.trim().split('\n').at(-1) ?? '');
}

/** Відмову програма друкує в JSON. Коли лежить увесь сайт, усередині ціла сторінка HTML. */
function refusalOf(said: string): Problem {
  let answer: { status?: number; error?: string } = {};
  try {
    answer = JSON.parse(said.split('\n').at(-1) ?? '');
  } catch {
    // Не JSON: покажемо, як є.
  }
  const { status = 0, error = said } = answer;
  if (status >= 500) return new Outage(`Spheron зараз не відповідає (помилка ${status}).`);
  if (/not reachable|did not answer in time/.test(error)) {
    return new Outage('Spheron зараз не відповідає.');
  }
  return new Problem(error);
}

/** Ubuntu 24.04 із драйвером відеокарти. */
const systemOf = ({ os_options }: Offer) =>
  os_options.find((name) => /24\.04.*cuda/i.test(name) && !/docker/i.test(name));

/** Найдешевша вільна карта. Перерваних (SPOT) не беремо: їх можуть забрати посеред роботи. */
async function findOffer(gpu: string, top: number): Promise<Offer> {
  const word = gpu.replace(/^RTX(PRO)?/, '').split('_')[0] ?? gpu;
  const { data } = await spheron<{ data: { gpuType: string; offers: Offer[] }[] }>(
    ...['offers', '--search', word, '--limit', '50'],
  );
  const inEurope = ({ clusters }: Offer) => Number(!clusters[0]?.startsWith('EU'));
  const [offer] = data
    .filter(({ gpuType }) => gpuType === gpu)
    .flatMap(({ offers }) => offers)
    .filter((one) => one.available && one.gpuCount === 1 && one.instanceType !== 'SPOT')
    .filter((one) => one.price <= top && systemOf(one))
    .sort((a, b) => a.price - b.price || inEurope(a) - inEurope(b));
  if (!offer) throw new Problem(`Вільної ${gpu} до ${top} $ за годину зараз немає.`);
  return offer;
}

const save = (state: State) => writeFile(STATE, JSON.stringify(state, null, 2));

/** Що ми знаємо про сервер і що каже про нього Spheron. null, якщо його вже немає. */
async function rented(): Promise<{ state: State; server: Server } | null> {
  if (!existsSync(STATE)) return null;
  const state: State = JSON.parse(await readFile(STATE, 'utf8'));
  const server = await spheron<Server>('get', state.id);
  if (server.status !== 'terminated' && server.status !== 'failed') return { state, server };
  await closeTunnel(state);
  await rm(HOME, { recursive: true });
  console.log(`Сервер видалено. Він коштував ${dollars(server.totalCost ?? 0)}.`);
  return null;
}

const dollars = (sum: number) => `${sum.toFixed(2).replace('.', ',')} $`;
const clock = (time: string) =>
  new Date(time).toLocaleTimeString('uk', { hour: '2-digit', minute: '2-digit' });

/** Програма з OpenSSH. На Windows саме системна: та, що в Git, інакше читає права на ключ. */
function openSsh(name: string): string {
  const system = path.join(process.env.SystemRoot ?? '', 'System32/OpenSSH', `${name}.exe`);
  return process.platform === 'win32' && existsSync(system) ? system : name;
}

function sshArgs({ port = 22 }: State, more: string[]): string[] {
  const options = {
    IdentitiesOnly: 'yes',
    StrictHostKeyChecking: 'accept-new',
    UserKnownHostsFile: `"${path.join(HOME, 'known_hosts').replaceAll('\\', '/')}"`,
    ConnectTimeout: '8',
    ServerAliveInterval: '15',
    ExitOnForwardFailure: 'yes',
    LogLevel: 'ERROR',
  };
  return [
    // Без -F none у справу втрутилися б ключі й налаштування з домашньої теки людини.
    ...['-F', 'none', '-i', path.join(HOME, 'key'), '-p', String(port)],
    ...Object.entries(options).flatMap(([name, value]) => ['-o', `${name}=${value}`]),
    ...more,
  ];
}

const remote = (state: State, command: string, input?: string) =>
  run(openSsh('ssh'), sshArgs(state, [state.login ?? '', command]), input);

const healthy = () =>
  fetch(`${ADDRESS}/api/v2/health`, { signal: AbortSignal.timeout(3000) }).then(
    ({ ok }) => ok,
    () => false,
  );

async function closeTunnel({ tunnel }: State) {
  if (!tunnel) return;
  if (process.platform === 'win32') {
    // Лише якщо цей номер і досі має програма ssh.
    const only = ['/FI', `PID eq ${tunnel}`, '/FI', 'IMAGENAME eq ssh.exe'];
    await run('taskkill', ['/F', ...only]).catch(() => {});
  } else {
    try {
      process.kill(tunnel);
    } catch {
      // Уже закрився.
    }
  }
}

/** Веде порт цього компʼютера до ComfyUI на сервері. Назовні на сервері нічого не відкрито. */
async function connect(state: State) {
  if (await healthy()) return;
  await closeTunnel(state);
  const child = spawn(
    openSsh('ssh'),
    sshArgs(state, ['-N', '-L', '8189:127.0.0.1:8189', state.login ?? '']),
    { detached: true, stdio: 'ignore', windowsHide: true },
  );
  child.unref();
  state.tunnel = child.pid ?? null;
  await save(state);
  for (let tries = 0; tries < 20; tries++) {
    if (await healthy()) return;
    await sleep(1000);
  }
  throw new Problem('ComfyUI на сервері не відповідає. Подивися npm run gpu -- status.');
}

async function rent(offer: Offer, hours: number): Promise<State> {
  const ends = new Date(Date.now() + hours * 3_600_000).toISOString().replace(/\.\d+Z$/, 'Z');
  await rm(HOME, { recursive: true, force: true });
  await mkdir(HOME, { recursive: true });
  const key = path.join(HOME, 'key');
  const kind = ['-q', '-t', 'ed25519', '-N', '', '-C', 'adforge-studio'];
  await run(openSsh('ssh-keygen'), [...kind, '-f', key]);
  const server = await spheron<Server>(
    ...['deploy', '--provider', offer.provider, '--offer-id', offer.offerId],
    ...['--gpu-type', flags.gpu, '--gpu-count', '1', '--region', offer.clusters[0] ?? ''],
    ...['--operating-system', systemOf(offer) ?? '', '--instance-type', offer.instanceType],
    ...['--name', 'adforge-studio', '--timers', JSON.stringify({ terminateAt: ends })],
    ...['--ssh-public-key', (await readFile(`${key}.pub`, 'utf8')).trim()],
  );
  const state = { id: server.id, usdPerHour: server.hourlyRate ?? offer.price, ends };
  await save(state);
  return state;
}

async function waitForSsh(state: State) {
  const deadline = Date.now() + 12 * 60_000;
  while (Date.now() < deadline) {
    const server = await spheron<Server>('get', state.id).catch((error) => {
      // Оренда вже йде, тож через короткий збій сервер не кидаємо.
      if (error instanceof Outage) return null;
      throw error;
    });
    if (server?.status === 'failed' || server?.status === 'terminated') {
      throw new Problem(`Сервер не запустився: ${server.failureReason ?? server.status}`);
    }
    if (server?.status === 'running' && server.ipAddress) {
      state.login = `${server.sshUser ?? server.user ?? 'root'}@${server.ipAddress}`;
      state.port = server.sshPort ?? 22;
      const answers = await remote(state, 'true').then(
        () => true,
        () => false,
      );
      if (answers) return save(state);
    }
    await sleep(5000);
  }
  throw new Problem('Сервер не відповідає по SSH.');
}

async function install(state: State) {
  const readme = await readFile('graphs/README.md', 'utf8');
  const models = readme.match(/<<'END'\r?\n([\s\S]+?)\r?\nEND/)?.[1];
  if (!models) throw new Problem('У graphs/README.md немає переліку моделей.');
  const script = await readFile('scripts/gpu-setup.sh', 'utf8');
  await remote(state, 'cat > models.txt', `${models.replaceAll('\r', '')}\n`);
  await remote(state, 'cat > setup.sh', script.replaceAll('\r', ''));
  await remote(state, 'setsid nohup bash setup.sh > setup.log 2>&1 < /dev/null &');
  const deadline = Date.now() + 40 * 60_000;
  let told = 0;
  while (Date.now() < deadline) {
    // Один обрив звʼязку нічого не означає: спитаємо ще раз.
    const log = (await remote(state, 'cat setup.log').catch(() => '')).trim().split('\n');
    for (const line of log.slice(told)) if (line) console.log(`  ${line}`);
    told = Math.max(told, log.length);
    if (log.some((line) => line.includes('НЕ ВИЙШЛО'))) {
      const logs = 'tail -n 15 apt.log pip.log hf.log curl.log comfy.log proxy.log 2>/dev/null';
      throw new Problem(`Встановити не вийшло.\n${await remote(state, `${logs}; true`)}`);
    }
    if (log.some((line) => line.includes('ГОТОВО'))) return;
    await sleep(5000);
  }
  throw new Problem('Сервер не встиг підготуватися за 40 хвилин.');
}

async function up() {
  const [hours, top] = [Number(flags.hours), Number(flags.top)];
  if (!(hours >= 0.5 && hours <= 12)) throw new Problem('Час: від 0.5 до 12 годин.');
  const known = await rented();
  if (known) {
    await connect(known.state);
    return report(known.state);
  }
  if (await healthy()) throw new Problem(`За адресою ${ADDRESS} уже хтось відповідає.`);
  const offer = await findOffer(flags.gpu, top);
  console.log(
    `${flags.gpu} у ${offer.provider}, ${offer.clusters[0]}: ${dollars(offer.price)} за годину, ` +
      `разом не більше ${dollars(offer.price * hours)}.`,
  );
  if (!flags.yes) return console.log('Нічого не орендовано. Щоб орендувати, додай --yes.');
  const state = await rent(offer, hours);
  console.log(`Орендовано, сам видалиться о ${clock(state.ends)}. Чекаю, доки ввімкнеться.`);
  try {
    await waitForSsh(state);
    console.log('Сервер відповідає, ставлю ComfyUI.');
    await install(state);
    await connect(state);
  } catch (error) {
    if (flags.keep) console.error('Сервер лишився й коштує грошей: npm run gpu -- down');
    else await down();
    throw error;
  }
  report(state);
}

function report({ usdPerHour, ends }: State) {
  console.log(
    [
      `ComfyUI готовий: ${ADDRESS}. Сервер видалиться сам о ${clock(ends)}.`,
      'Впиши в .env і перезапусти застосунок:',
      `COMFY_BASE_URL=${ADDRESS}`,
      `COMFY_USD_PER_HOUR=${usdPerHour.toFixed(2).replace('.', ',')}`,
    ].join('\n'),
  );
}

/** Кожна хвилина сервера коштує грошей, тож під час збою у Spheron пробуємо, доки не вийде. */
async function down() {
  for (let told = false; ; told = true) {
    try {
      return await remove();
    } catch (error) {
      if (!(error instanceof Outage)) throw error;
      if (!told) {
        console.log(
          `${error.message} Сервер досі працює, пробую видалити його кожні 15 секунд. ` +
            'Не закривай це вікно, доки не напишу, що видалено.',
        );
      }
      await sleep(15_000);
    }
  }
}

async function remove() {
  let known = await rented();
  if (!known) return console.log('Нічого не орендовано.');
  await closeTunnel(known.state);
  if (known.server.status !== 'terminating') {
    await spheron('terminate', known.state.id, '--when-allowed');
  }
  for (let tries = 0; tries < 20; tries++) {
    known = await rented();
    if (!known) return;
    const planned = known.server.timers?.terminateAt?.fireAt;
    if (planned && Date.parse(planned) < Date.parse(known.state.ends)) {
      // Дехто здає щонайменше на 20 хвилин: за них уже заплачено.
      await save({ ...known.state, ends: planned, tunnel: null });
      return console.log(`Сервер має найменший час оренди й видалиться сам о ${clock(planned)}.`);
    }
    await sleep(6000);
  }
  throw new Problem('Spheron ще не підтвердив видалення. Запусти цю команду ще раз.');
}

async function status() {
  const known = await rented();
  if (!known) return console.log('Нічого не орендовано.');
  const { state, server } = known;
  const answers = (await healthy()) ? 'відповідає' : 'не відповідає: npm run gpu -- connect';
  console.log(
    `Сервер ${server.status}, ${dollars(state.usdPerHour)} за годину, ` +
      `уже ${dollars(server.totalCost ?? 0)}, видалиться о ${clock(state.ends)}. ComfyUI ${answers}.`,
  );
}

async function reconnect() {
  const known = await rented();
  if (!known) throw new Problem('Нічого не орендовано.');
  await connect(known.state);
  report(known.state);
}

const COMMANDS: Record<string, () => Promise<void>> = { up, down, status, connect: reconnect };
const command = COMMANDS[positionals[0] ?? ''];
try {
  if (!command) throw new Problem('Команди: up, connect, status, down.');
  await command();
} catch (error) {
  if (!(error instanceof Problem)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
