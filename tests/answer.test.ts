import { describe, expect, it } from 'vitest';
import { closingWords } from '@/domain/answer';

describe('останні слова Claude', () => {
  it('бере підсумок, а не таблицю чи список', () => {
    const answer = [
      'Збережено пʼять ідей:',
      '| Ідея | Назва |\n|---|---|\n| AF-0003 | Перелік |',
      '- перша\n- друга',
      'Почати варто з **AF-0003**: найпростіша\nу виробництві.',
      '| ще | таблиця |',
    ].join('\n\n');
    expect(closingWords(answer)).toBe('Почати варто з AF-0003: найпростіша у виробництві.');
  });

  it('обрізає довге за словом і терпить порожнє', () => {
    expect(closingWords('слово '.repeat(100), 20)).toBe('слово слово слово…');
    expect(closingWords('')).toBe('');
    expect(closingWords('| лише | таблиця |')).toBe('');
  });
});
