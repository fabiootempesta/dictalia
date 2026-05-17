const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT_DIR = path.join(__dirname, '..', 'build');

function crc32(buf) {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ table[(c ^ buf[i]) & 0xFF];
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

function ihdr(width, height) {
  const buf = Buffer.alloc(13);
  buf.writeUInt32BE(width, 0);
  buf.writeUInt32BE(height, 4);
  buf[8] = 8;   // bit depth
  buf[9] = 6;   // RGBA
  buf[10] = 0;  // compression
  buf[11] = 0;  // filter
  buf[12] = 0;  // interlace
  return buf;
}

function buildPng(width, height, pixelFn) {
  const rowBytes = width * 4;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (rowBytes + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelFn(x, y, width, height);
      const off = y * (rowBytes + 1) + 1 + x * 4;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
      raw[off + 3] = a;
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr(width, height)),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const RED = [239, 68, 68];
const RED_DARK = [185, 28, 28];
const WHITE = [248, 250, 252];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function pixelFor(x, y, size) {
  const cx = size / 2 - 0.5;
  const cy = size / 2 - 0.5;
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const radius = size * 0.46;

  const circleAlpha = 1 - smoothstep(radius - 0.7, radius + 0.7, dist);
  if (circleAlpha <= 0) return [0, 0, 0, 0];

  const gradT = Math.max(0, Math.min(1, (y / size + 0.2)));
  const r = Math.round(RED[0] * (1 - gradT * 0.25) + RED_DARK[0] * (gradT * 0.25));
  const g = Math.round(RED[1] * (1 - gradT * 0.25) + RED_DARK[1] * (gradT * 0.25));
  const b = Math.round(RED[2] * (1 - gradT * 0.25) + RED_DARK[2] * (gradT * 0.25));

  const micCapsuleW = size * 0.20;
  const micCapsuleH = size * 0.32;
  const micCapsuleRadius = micCapsuleW / 2;
  const micCY = size * 0.42;
  const ady = y - micCY;
  const adx = Math.abs(dx);
  let inMic = false;
  if (Math.abs(ady) <= micCapsuleH / 2 - micCapsuleRadius && adx <= micCapsuleW / 2) {
    inMic = true;
  } else {
    const refY = ady < 0 ? micCY - (micCapsuleH / 2 - micCapsuleRadius) : micCY + (micCapsuleH / 2 - micCapsuleRadius);
    const ddx = x - cx;
    const ddy = y - refY;
    if (Math.sqrt(ddx * ddx + ddy * ddy) <= micCapsuleRadius) inMic = true;
  }

  const stemTop = size * 0.62;
  const stemBottom = size * 0.74;
  const baseY = size * 0.78;
  const standY = size * 0.84;
  const standHalfW = size * 0.14;

  let inMicShape = inMic;
  if (!inMicShape) {
    if (y >= stemTop && y <= stemBottom && adx <= size * 0.02) inMicShape = true;
    if (y >= baseY && y <= standY && adx <= standHalfW && adx >= standHalfW - size * 0.035) inMicShape = true;
    const arcOuter = size * 0.30;
    const arcInner = size * 0.24;
    const arcCY = size * 0.50;
    const ddx = x - cx;
    const ddy = y - arcCY;
    const ad = Math.sqrt(ddx * ddx + ddy * ddy);
    if (ad >= arcInner && ad <= arcOuter && y >= arcCY) inMicShape = true;
  }

  if (inMicShape) {
    return [WHITE[0], WHITE[1], WHITE[2], Math.round(255 * circleAlpha)];
  }

  return [r, g, b, Math.round(255 * circleAlpha)];
}

function generate(size, outPath) {
  const png = buildPng(size, size, (x, y) => pixelFor(x, y, size));
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
  console.log(`gerado ${outPath} (${size}x${size}, ${png.length} bytes)`);
}

generate(16, path.join(OUT_DIR, 'tray.png'));
generate(32, path.join(OUT_DIR, 'tray@2x.png'));
generate(512, path.join(OUT_DIR, 'icon.png'));
generate(256, path.join(OUT_DIR, 'icon-256.png'));
