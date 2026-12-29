import path from 'node:path';

const read = (name: string, fallback: string) => process.env[name] || fallback;

export const env = {
  databaseUrl: read('DATABASE_URL', 'postgres://adforge_app:adforge_app@127.0.0.1:5544/adforge'),
  databaseOwnerUrl: read('DATABASE_OWNER_URL', 'postgres://adforge:adforge@127.0.0.1:5544/adforge'),
  mediaDir: path.resolve(/* turbopackIgnore: true */ read('MEDIA_DIR', './data/media')),
  allowedHosts: read('ALLOWED_HOSTS', '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean),
  /** Назви змінних такі, як у SDK ComfyUI. Він читає їх щоразу сам, тож і ми не запамʼятовуємо. */
  get comfy() {
    return {
      url: read('COMFY_BASE_URL', ''),
      key: read('COMFY_API_KEY', ''),
      usdPerHour: Number(read('COMFY_USD_PER_HOUR', '').replace(',', '.')) || null,
    };
  },
  /** Своя програма FFmpeg. Порожньо: беремо ту, яку приніс npm. */
  get ffmpeg() {
    return read('FFMPEG_PATH', '');
  },
};
