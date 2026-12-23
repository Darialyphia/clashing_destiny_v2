// just enough PNG to read the installed sprite sheets and write previews, without dependencies
import fs from 'node:fs';
import zlib from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const COLOR_TYPES = { RGB: 2, INDEXED: 3, RGBA: 6 };
const CHANNELS = { 2: 3, 3: 1, 6: 4 };

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

const crc = bytes => {
  let c = ~0;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return ~c >>> 0;
};

const chunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc(body));
  return Buffer.concat([length, body, checksum]);
};

/** writes an RGB image; getPixel(x, y) returns [r, g, b] */
export const writePng = (file, width, height, getPixel) => {
  const stride = width * 3 + 1;
  const data = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(getPixel(x, y), y * stride + 1 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = COLOR_TYPES.RGB;
  fs.writeFileSync(
    file,
    Buffer.concat([
      SIGNATURE,
      chunk('IHDR', header),
      chunk('IDAT', zlib.deflateSync(data)),
      chunk('IEND', Buffer.alloc(0))
    ])
  );
};

const paeth = (left, up, upLeft) => {
  const p = left + up - upLeft;
  const [dl, du, dul] = [left, up, upLeft].map(v => Math.abs(p - v));
  if (dl <= du && dl <= dul) return left;
  return du <= dul ? up : upLeft;
};

const FILTERS = [
  () => 0,
  left => left,
  (_, up) => up,
  (left, up) => (left + up) >> 1,
  paeth
];

/** reads an RGB, RGBA or indexed PNG; get(x, y) returns [r, g, b, a] */
export const readPng = file => {
  const bytes = fs.readFileSync(file);
  const compressed = [];
  let width, height, depth, colorType, colors, alphas;
  for (let at = SIGNATURE.length; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      colorType = data[9];
    }
    if (type === 'IDAT') compressed.push(data);
    if (type === 'PLTE') colors = data;
    if (type === 'tRNS') alphas = data;
    at += 12 + length;
  }

  const raw = zlib.inflateSync(Buffer.concat(compressed));
  const channels = CHANNELS[colorType];
  const pixelSize = Math.max(1, (channels * depth) / 8);
  const stride = Math.ceil((width * channels * depth) / 8);
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = FILTERS[raw[y * (stride + 1)]];
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i;
      const left = i >= pixelSize ? pixels[at - pixelSize] : 0;
      const up = y ? pixels[at - stride] : 0;
      const upLeft = y && i >= pixelSize ? pixels[at - stride - pixelSize] : 0;
      pixels[at] = raw[y * (stride + 1) + 1 + i] + filter(left, up, upLeft);
    }
  }

  const getIndexed = (x, y) => {
    const perByte = 8 / depth;
    const byte = pixels[y * stride + Math.floor(x / perByte)];
    const i = (byte >> ((perByte - 1 - (x % perByte)) * depth)) & ((1 << depth) - 1);
    const alpha = alphas && i < alphas.length ? alphas[i] : 255;
    return [colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2], alpha];
  };
  const getDirect = (x, y) => {
    const at = y * stride + x * pixelSize;
    const alpha = colorType === COLOR_TYPES.RGBA ? pixels[at + 3] : 255;
    return [pixels[at], pixels[at + 1], pixels[at + 2], alpha];
  };
  return {
    width,
    height,
    get: colorType === COLOR_TYPES.INDEXED ? getIndexed : getDirect
  };
};
