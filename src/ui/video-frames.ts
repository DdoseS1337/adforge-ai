/** Перші секунди вирішують, чи дивитимуться далі, тому їх беремо щільніше. */
const OPENING = [0.1, 1, 2, 3];
const MAX_FRAMES = 8;
const MAX_SIDE = 1280;

export type Frame = { image: Blob; timeMs: number };

export function frameTimes(duration: number): number[] {
  const last = Math.max(0, duration - 0.2);
  const opening = OPENING.filter((time) => time <= last);
  const from = opening.at(-1) ?? 0;
  const rest = Math.min(MAX_FRAMES - opening.length, Math.ceil((last - from) / 1.5));
  const later = Array.from({ length: rest }, (_, i) => from + ((last - from) * (i + 1)) / rest);
  return [...opening, ...later].map((time) => Math.round(time * 100) / 100);
}

function settled(video: HTMLVideoElement, event: 'loadeddata' | 'seeked'): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('Відео не відповідає')), 15_000);
    const done = () => finish();
    const failed = () => finish(new Error('Браузер не вміє відкрити це відео'));
    function finish(error?: Error) {
      clearTimeout(timer);
      video.removeEventListener(event, done);
      video.removeEventListener('error', failed);
      if (error) reject(error);
      else resolve();
    }
    video.addEventListener(event, done);
    video.addEventListener('error', failed);
  });
}

/** Бере кадри з відео просто в браузері: на компʼютері не потрібен FFmpeg. */
export async function captureFrames(file: Blob): Promise<Frame[]> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const url = URL.createObjectURL(file);
  try {
    const ready = settled(video, 'loadeddata');
    video.src = url;
    await ready;

    const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Браузер не дав намалювати кадр');

    const frames: Frame[] = [];
    for (const time of frameTimes(video.duration)) {
      const moved = settled(video, 'seeked');
      video.currentTime = time;
      await moved;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', 0.86);
      });
      if (image) frames.push({ image, timeMs: Math.round(time * 1000) });
    }
    return frames;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
