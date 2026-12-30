import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { lettersIn, placeLines, withoutStress } from '@/domain/voice';
import { measure, speak, speakerOf } from '@/server/voice';
import { toneWav, withVoice } from './fake-voice';

const say = (line: string, workspaceId = randomUUID(), signal?: AbortSignal) => {
  const speaker = speakerOf();
  if (!speaker) throw new Error('Голос не підключено');
  return speak(workspaceId, line, speaker, signal);
};

describe('місце реплік у ролику', () => {
  it('коротка звучить разом зі своїм кадром і без прискорення', () => {
    const [first, second] = placeLines(
      [
        { start: 0, seconds: 1.5 },
        { start: 3, seconds: 2 },
      ],
      6,
    );
    expect(first).toMatchObject({ at: 0.15, tempo: 1 });
    expect(second).toMatchObject({ at: 3.15, tempo: 1 });
  });

  it('довша за кадр звучить швидше, а решту договорює в наступному', () => {
    const [first, second] = placeLines(
      [
        { start: 0, seconds: 4 },
        { start: 3, seconds: 1 },
      ],
      6,
    );
    expect(first).toMatchObject({ at: 0.15, tempo: 1.25 });
    expect(first?.until).toBeCloseTo(3.35);
    // Одна репліка на другу не налазить.
    expect(second?.at).toBeCloseTo(3.45);
  });

  it('остання завжди скінчується разом із роликом', () => {
    const [line] = placeLines([{ start: 3, seconds: 3.9 }], 6);
    expect(line?.tempo).toBeGreaterThan(1.25);
    expect(line?.until).toBeCloseTo(5.9);
  });
});

it('що довший кадр, то довша репліка, а в дуже короткий не влізе жодна', () => {
  expect([0.5, 2, 3, 4, 5].map(lettersIn)).toEqual([0, 18, 34, 50, 66]);
});

it('позначки наголосу словами не є', () => {
  expect(withoutStress('зам+ок і за\u0301мок')).toBe('замок і замок');
});

describe('диктор', () => {
  it('не підключений, доки немає адреси й голосу', () => {
    expect(speakerOf()).toBeNull();
  });

  it('начитує репліку один раз, а далі береться запис', async () => {
    await withVoice(async (asked) => {
      const workspaceId = randomUUID();
      const first = await say('Вгадай, що це.', workspaceId);
      expect(first.seconds).toBeCloseTo(1, 2);
      expect(await say('Вгадай, що це.', workspaceId)).toEqual(first);
      expect(asked).toEqual([
        {
          path: '/v1/audio/speech',
          key: null,
          body: {
            ...{ model: 'tts-1', voice: 'oksana' },
            ...{ input: 'Вгадай, що це.', response_format: 'wav' },
          },
        },
      ]);
      // Інші слова й інший простір начитуються окремо.
      await say('Вгад+ай, що це.', workspaceId);
      await say('Вгадай, що це.');
      expect(asked).toHaveLength(3);
    });
  });

  it('каже зрозуміло, чому не вийшло', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const refused = { status: 400, text: '{"error":{"message":"unknown voice"}}' };
    await withVoice(() => expect(say('Раз')).rejects.toThrow('(400): unknown voice'), refused);
    await withVoice(() => expect(say('Раз')).rejects.toThrow('(502).'), { status: 502, text: '' });
    await withVoice(() => expect(say('Раз')).rejects.toThrow('має повертати WAV'), { text: 'ID3' });
    await withVoice(() => expect(say('Раз')).rejects.toThrow('повернув тишу'), { loud: 0 });
    const gone = await withVoice(async () => speakerOf());
    if (!gone) throw new Error('Голосу немає');
    await expect(speak(randomUUID(), 'Раз', gone)).rejects.toThrow('Диктор не відповідає');
    log.mockRestore();
  });

  it('спиняється, як попросили', async () => {
    await withVoice(async () => {
      const stopped = AbortSignal.abort(new Error('Досить'));
      await expect(say('Раз', randomUUID(), stopped)).rejects.toThrow('Досить');
    });
  });
});

describe('запис голосу', () => {
  it('тихий підсилює, а гучний стишує до однакового', () => {
    const [quiet, loud] = [0.1, 0.8].map((level) => measure(toneWav({ loud: level })));
    expect((quiet?.gain ?? 0) * 0.1).toBeCloseTo((loud?.gain ?? 0) * 0.8, 3);
  });

  it('читає й тоді, коли сервер не знав розміру наперед', () => {
    const wav = toneWav({ seconds: 0.5 });
    wav.writeUInt32LE(0xffffffff, 40);
    expect(measure(wav).seconds).toBeCloseTo(0.5, 2);
  });
});
