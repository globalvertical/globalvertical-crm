import crypto from 'node:crypto';

/**
 * Image preparation for the PDF exporter.
 *
 * Cargo photos can be multi-megabyte phone pictures. Embedding them untouched
 * would blow past the 2 MB PDF budget, so every image is normalised to JPEG
 * (flattened, EXIF-rotated, resized) before PDFKit sees it. `sharp` is an
 * optional dependency: if it cannot load (e.g. unusual CI image) the original
 * bytes are used and the exporter falls back to a smaller layout.
 */

const cache = new Map<string, Buffer>();

export interface PreparedImage {
  buffer: Buffer;
  width: number;
  height: number;
  bytes: number;
}

async function loadSharp(): Promise<((input: Buffer) => any) | null> {
  // On low-CPU free hosts sharp's resize is the slowest part of PDF export;
  // PDF_SHARP=off embeds the original bytes instead (budget fallback still applies).
  if (process.env.PDF_SHARP === 'off') return null;
  try {
    const mod = await import('sharp');
    return (mod as unknown as { default: (input: Buffer) => any }).default;
  } catch {
    return null;
  }
}

export async function prepareImage(
  input: Buffer,
  options: { maxWidth: number; quality?: number }
): Promise<PreparedImage> {
  const key = crypto
    .createHash('sha1')
    .update(input)
    .update(`:${options.maxWidth}:${options.quality ?? 82}`)
    .digest('hex');
  const cached = cache.get(key);
  if (cached) {
    return { buffer: cached, width: options.maxWidth, height: 0, bytes: cached.byteLength };
  }

  const sharp = await loadSharp();
  if (!sharp) {
    cache.set(key, input);
    return { buffer: input, width: options.maxWidth, height: 0, bytes: input.byteLength };
  }

  try {
    const pipeline = sharp(input)
      .rotate()
      .resize({ width: options.maxWidth, withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: options.quality ?? 82, mozjpeg: true, progressive: true });
    const output = (await pipeline.toBuffer()) as Buffer;
    const meta = (await sharp(output).metadata()) as { width?: number; height?: number };
    cache.set(key, output);
    // keep the in-process cache bounded (exports are infrequent but images repeat)
    if (cache.size > 120) {
      const first = cache.keys().next().value;
      if (first) cache.delete(first);
    }
    return { buffer: output, width: meta.width ?? options.maxWidth, height: meta.height ?? 0, bytes: output.byteLength };
  } catch {
    return { buffer: input, width: options.maxWidth, height: 0, bytes: input.byteLength };
  }
}

export function clearImageCache(): void {
  cache.clear();
}
