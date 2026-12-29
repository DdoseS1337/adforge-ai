import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { signImage, signVideo } from '@/server/provenance';
import { fakeVideo, hideNotes, productPhoto } from './fake-comfy';

const has = (file: Buffer, text: string) => file.includes(Buffer.from(text, 'latin1'));

describe('позначка про модель', () => {
  it('у картинці замінює собою граф і опис', async () => {
    const source = hideNotes(await productPhoto());
    expect(has(source, 'spruce')).toBe(true);
    for (const format of ['png', 'jpeg'] as const) {
      const signed = await signImage(source, 'mixed', format);
      expect(has(signed, 'spruce')).toBe(false);
      const { xmp } = await sharp(signed).metadata();
      expect(xmp?.toString('utf8')).toContain('compositeWithTrainedAlgorithmicMedia');
    }
  });

  it('у ролику стирає граф, а кадри лишає на тих самих місцях', () => {
    const source = fakeVideo();
    const signed = signVideo(source, 'drawn');
    expect(has(source, 'spruce')).toBe(true);
    expect(has(signed, 'spruce')).toBe(false);
    expect(has(signed, 'digitalsourcetype/trainedAlgorithmicMedia')).toBe(true);
    const frames = Buffer.from('кадри', 'utf8');
    expect(signed.indexOf(frames)).toBe(source.indexOf(frames));
  });

  it('пошкоджений ролик не приймає', () => {
    expect(() => signVideo(fakeVideo().subarray(0, 60), 'drawn')).toThrow('пошкоджено');
  });
});
