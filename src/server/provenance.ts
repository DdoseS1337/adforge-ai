import sharp from 'sharp';

/**
 * Файли від ComfyUI несуть у собі весь граф і опис. Перш ніж зберегти, прибираємо це й ставимо
 * міжнародну позначку IPTC: що саме тут намалювала модель.
 */

const SOURCE_TYPES = {
  /** Справжній товар на намальованому тлі. */
  mixed: 'compositeWithTrainedAlgorithmicMedia',
  /** Намальовано все, разом із товаром. */
  drawn: 'trainedAlgorithmicMedia',
  /** Складено зі справжніх фото й відео: модель тут нічого не малювала. */
  composed: 'composite',
} as const;
export type Origin = keyof typeof SOURCE_TYPES;

const xmp = (origin: Origin) =>
  [
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/">',
    `<Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/${SOURCE_TYPES[origin]}</Iptc4xmpExt:DigitalSourceType>`,
    '</rdf:Description></rdf:RDF></x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('');

/** Перезаписує картинку: старі метадані sharp не переносить, лишається тільки позначка. */
export function signImage(image: Uint8Array, origin: Origin, format: 'png' | 'jpeg') {
  const clean = sharp(image).toColourspace('srgb').withXmp(xmp(origin));
  return format === 'png'
    ? clean.png({ compressionLevel: 6 }).toBuffer()
    : clean.jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toBuffer();
}

/** Так Adobe домовилася зберігати XMP у MP4: окремий блок uuid із цим номером. */
const XMP_BOX = Buffer.from('be7acfcb97a942e89c71999491e3afac', 'hex');

/** Блоки з описами: у них ComfyUI і ховає граф. На кадри й звук вони не впливають. */
const NOTES = new Set(['udta', 'meta']);
const PARENTS = new Set(['moov', 'trak', 'mdia']);

function eraseNotes(file: Buffer, from: number, to: number) {
  let at = from;
  while (at + 8 <= to) {
    let size = file.readUInt32BE(at);
    let header = 8;
    if (size === 1) {
      size = Number(file.readBigUInt64BE(at + 8));
      header = 16;
    }
    if (size === 0) size = to - at;
    if (size < header || at + size > to) throw new Error('Ролик пошкоджено');
    const type = file.toString('latin1', at + 4, at + 8);
    if (NOTES.has(type)) {
      // Розмір блока лишаємо, тож адреси кадрів у файлі не зсуваються.
      file.write('free', at + 4, 'latin1');
      file.fill(0, at + header, at + size);
    } else if (PARENTS.has(type)) {
      eraseNotes(file, at + header, at + size);
    }
    at += size;
  }
}

/** Стирає з ролика граф та опис і дописує позначку. Самі кадри не чіпає. */
export function signVideo(video: Uint8Array, origin: Origin): Buffer {
  const file = Buffer.from(video);
  eraseNotes(file, 0, file.length);
  const packet = Buffer.from(xmp(origin), 'utf8');
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + XMP_BOX.length + packet.length);
  head.write('uuid', 4, 'latin1');
  return Buffer.concat([file, head, XMP_BOX, packet]);
}
