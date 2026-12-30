/** Репліка в ролику: коли починається й закінчується і наскільки швидше за запис вона звучить. */
export type Placed = { at: number; until: number; tempo: number };

/** Репліка чекає після склейки: удар на ній заглушив би перше слово. */
const LEAD = 0.15;
const PAUSE = 0.1;
/** Якщо ще швидше, то вже чути, що запис прискорено. */
const FASTEST = 1.25;

/**
 * Розкладає репліки за часом. Кожна починається разом зі своїм кадром. Довшу за кадр диктор каже
 * трохи швидше й договорює вже в наступному, а остання мусить скінчитися разом із роликом.
 */
export function placeLines<T extends { start: number; seconds: number }>(
  lines: T[],
  total: number,
): (T & Placed)[] {
  let free = 0;
  return lines.map((line, index) => {
    const at = Math.max(line.start + LEAD, free);
    const next = lines[index + 1];
    const end = next ? next.start + LEAD : total;
    const needed = line.seconds / Math.max(end - PAUSE - at, 0.1);
    const tempo = Math.max(1, Math.min(needed, next ? FASTEST : 2));
    const until = at + line.seconds / tempo;
    free = until + PAUSE;
    return { ...line, at, until, tempo };
  });
}

/** Темп голосів, що йдуть із проєктом: виміряно на 137 репліках сценаріїв, помилка до третини секунди. */
const LETTERS_PER_SECOND = 12.8;
/** Стільки часу йде на вдих і протягнутий кінець фрази, хоч яка вона коротка. */
const BREATH = 0.75;

/** Скільки знаків диктор устигне сказати за кадр: далі довелося б ковтати слова. */
export const lettersIn = (seconds: number) =>
  Math.max(0, Math.floor(((seconds - LEAD - PAUSE) * FASTEST - BREATH) * LETTERS_PER_SECOND));

/** Прибирає позначки наголосу: знак над голосною або плюс перед нею. */
export const withoutStress = (line: string) => line.replace(/[\u0301+]/g, '');
