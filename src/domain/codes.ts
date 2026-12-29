/** К-012: збережена реклама. */
export function adCode(no: number): string {
  return `К-${String(no).padStart(3, '0')}`;
}

/** AF-0001: ідея. Цей самий код іде на початок назви оголошення в рекламному кабінеті. */
export function ideaCode(no: number): string {
  return `AF-${String(no).padStart(4, '0')}`;
}
