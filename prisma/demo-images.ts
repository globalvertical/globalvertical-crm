import zlib from 'node:zlib';

/**
 * Dependency-free PNG writer used to generate the demo cargo photos.
 * (A seed that needs ImageMagick/Sharp installed would not be "clone & run".)
 */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

type Painter = (x: number, y: number, width: number, height: number) => [number, number, number];

export function makePng(width: number, height: number, painter: Painter): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let offset = 0;
  for (let y = 0; y < height; y += 1) {
    raw[offset] = 0; // filter: none
    offset += 1;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = painter(x, y, width, height);
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      offset += 3;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
}

function insideRoundedRect(x: number, y: number, left: number, top: number, right: number, bottom: number, radius: number): boolean {
  if (x < left || x > right || y < top || y > bottom) return false;
  const cx = Math.max(left + radius, Math.min(x, right - radius));
  const cy = Math.max(top + radius, Math.min(y, bottom - radius));
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2 || (x >= left + radius && x <= right - radius) || (y >= top + radius && y <= bottom - radius);
}

export type DemoKind = 'table' | 'chair' | 'stroller' | 'window';

/**
 * Stylised product shots (flat illustration) so the demo PDF and cargo cards
 * show real embedded images instead of grey boxes.
 */
export function demoProductPng(kind: DemoKind, width = 480, height = 360): Buffer {
  const bg: Record<DemoKind, [[number, number, number], [number, number, number]]> = {
    table: [
      [244, 236, 221],
      [222, 205, 178]
    ],
    chair: [
      [231, 238, 246],
      [196, 213, 230]
    ],
    stroller: [
      [249, 238, 236],
      [236, 214, 209]
    ],
    window: [
      [233, 240, 236],
      [201, 219, 209]
    ]
  };

  return makePng(width, height, (x, y) => {
    const [top, bottom] = bg[kind];
    const gradient = mix(top, bottom, y / height);

    // soft vignette
    const dx = (x - width / 2) / (width / 2);
    const dy = (y - height / 2) / (height / 2);
    const shade = 1 - Math.min(0.18, (dx * dx + dy * dy) * 0.06);

    const base: [number, number, number] = [
      Math.round(gradient[0] * shade),
      Math.round(gradient[1] * shade),
      Math.round(gradient[2] * shade)
    ];

    // floor shadow
    const shadowY = height * 0.78;
    const shadowWidth = width * 0.36;
    if (Math.abs(y - shadowY) < height * 0.035 && Math.abs(x - width / 2) < shadowWidth) {
      return [Math.round(base[0] * 0.86), Math.round(base[1] * 0.86), Math.round(base[2] * 0.86)];
    }

    if (kind === 'table') {
      // table top
      if (insideRoundedRect(x, y, width * 0.14, height * 0.26, width * 0.86, height * 0.4, 14)) {
        return [138, 92, 55];
      }
      // legs
      if (y > height * 0.4 && y < height * 0.78) {
        if (Math.abs(x - width * 0.24) < 14 || Math.abs(x - width * 0.76) < 14) return [110, 71, 41];
      }
      // edge highlight
      if (insideRoundedRect(x, y, width * 0.14, height * 0.26, width * 0.86, height * 0.29, 8)) return [167, 117, 74];
      return base;
    }

    if (kind === 'chair') {
      // backrest
      if (insideRoundedRect(x, y, width * 0.34, height * 0.2, width * 0.66, height * 0.5, 22)) return [45, 80, 118];
      // seat
      if (insideRoundedRect(x, y, width * 0.3, height * 0.5, width * 0.7, height * 0.56, 10)) return [35, 64, 96];
      // legs
      if (y > height * 0.56 && y < height * 0.78) {
        if (Math.abs(x - width * 0.34) < 9 || Math.abs(x - width * 0.66) < 9) return [28, 52, 78];
      }
      return base;
    }

    if (kind === 'stroller') {
      // canopy
      if (insideRoundedRect(x, y, width * 0.28, height * 0.24, width * 0.7, height * 0.44, 34)) return [162, 78, 70];
      // seat
      if (insideRoundedRect(x, y, width * 0.3, height * 0.44, width * 0.68, height * 0.62, 12)) return [196, 104, 94];
      // wheels
      const wheelY = height * 0.74;
      for (const wheelX of [width * 0.34, width * 0.64]) {
        if ((x - wheelX) ** 2 + (y - wheelY) ** 2 < (height * 0.07) ** 2) return [51, 51, 51];
      }
      // handle
      if (Math.abs((y - height * 0.3) - (x - width * 0.68) * -0.3) < 5 && x > width * 0.66 && x < width * 0.8) return [80, 80, 80];
      return base;
    }

    // window panel
    if (insideRoundedRect(x, y, width * 0.18, height * 0.16, width * 0.82, height * 0.78, 10)) {
      const frame = 10;
      const inner =
        x > width * 0.18 + frame &&
        x < width * 0.82 - frame &&
        y > height * 0.16 + frame &&
        y < height * 0.78 - frame;
      if (!inner) return [96, 112, 104];
      const mullionV = Math.abs(x - width / 2) < 6;
      const mullionH = Math.abs(y - height * 0.47) < 6;
      if (mullionV || mullionH) return [96, 112, 104];
      // glass gradient
      return mix([190, 214, 205], [236, 244, 239], (x - width * 0.18) / (width * 0.64));
    }
    return base;
  });
}
