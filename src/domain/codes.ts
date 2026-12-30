/** К-012: збережена реклама. */
export function adCode(no: number): string {
  return `К-${String(no).padStart(3, '0')}`;
}

/** AF-0001: ідея. Цей самий код іде на початок назви оголошення в рекламному кабінеті. */
export function ideaCode(no: number): string {
  return `AF-${String(no).padStart(4, '0')}`;
}

/** Номер ідеї з назви оголошення. Код може стояти будь-де: назви в кабінеті часто дописують. */
export function ideaNoIn(name: string): number | null {
  const [, digits] = name.match(/(?<![\p{L}\d])AF-(\d{4,9})(?!\d)/iu) ?? [];
  return Number(digits ?? 0) || null;
}
