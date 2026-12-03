import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { prisma } from './prisma';
import { badRequest, notFound, tooLarge } from './errors';
import { safeFilename } from './utils';

export const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 10);
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/plain'
];
export const ALLOWED_TYPES = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_DOCUMENT_TYPES];

export const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'text/csv': '.csv',
  'text/plain': '.txt'
};

export function storageDriver(): 'local' | 's3' | 'db' {
  const driver = (process.env.STORAGE_DRIVER || 'local').toLowerCase();
  if (driver === 's3') return 's3';
  if (driver === 'db') return 'db';
  return 'local';
}

export function uploadRoot(): string {
  const configured = process.env.UPLOAD_DIR || './storage/uploads';
  return path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
}

export function backupRoot(): string {
  const configured = process.env.BACKUP_DIR || './storage/backups';
  return path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
}

export function kindOf(mimeType: string): 'IMAGE' | 'DOCUMENT' | 'OTHER' {
  if (mimeType.startsWith('image/')) return 'IMAGE';
  if (ALLOWED_DOCUMENT_TYPES.includes(mimeType)) return 'DOCUMENT';
  return 'OTHER';
}

export function assertUploadAllowed(mimeType: string, size: number): void {
  if (size <= 0) throw badRequest('文件为空');
  if (size > MAX_UPLOAD_BYTES) throw tooLarge(`文件超过 ${MAX_UPLOAD_MB}MB 限制`);
  if (!ALLOWED_TYPES.includes(mimeType)) {
    throw badRequest(`不支持的文件类型：${mimeType}（仅支持 JPG/PNG/WEBP/GIF/PDF/DOCX/XLSX/CSV/TXT）`);
  }
}

function assertSafeStoredName(storedName: string): void {
  if (!/^[A-Za-z0-9._\-/]+$/.test(storedName) || storedName.includes('..')) {
    throw badRequest('非法的文件路径');
  }
}

export interface StoredFile {
  storedName: string;
  url: string;
  size: number;
  driver: 'local' | 's3' | 'db';
  mimeType: string;
  filename: string;
}

/**
 * Persists an uploaded file. Local driver writes under UPLOAD_DIR/YYYY/MM and
 * serves it through /api/files (auth-checked); the S3 driver stores the same
 * relative key so switching drivers does not change the DB rows.
 */
export async function saveUpload(input: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  customerId?: string;
}): Promise<StoredFile> {
  assertUploadAllowed(input.mimeType, input.buffer.byteLength);
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const ext = EXT_BY_MIME[input.mimeType] ?? path.extname(input.filename) ?? '';
  const storedName = `${yyyy}/${mm}/${crypto.randomUUID()}${ext}`;
  const driver = storageDriver();

  if (driver === 's3') {
    const { putObject } = await import('./s3');
    await putObject(storedName, input.buffer, input.mimeType);
  } else if (driver === 'db') {
    await prisma.fileBlob.create({
      data: { key: `uploads/${storedName}`, mimeType: input.mimeType, size: input.buffer.byteLength, data: input.buffer }
    });
  } else {
    const target = path.join(uploadRoot(), storedName);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, input.buffer);
  }

  return {
    storedName,
    url: `/api/files/${storedName}`,
    size: input.buffer.byteLength,
    driver,
    mimeType: input.mimeType,
    filename: safeFilename(input.filename)
  };
}

export async function readUpload(storedName: string): Promise<Buffer> {
  assertSafeStoredName(storedName);
  const driver = storageDriver();
  if (driver === 's3') {
    const { getObject } = await import('./s3');
    return getObject(storedName);
  }
  if (driver === 'db') {
    const blob = await prisma.fileBlob.findUnique({ where: { key: `uploads/${storedName}` } });
    if (!blob) throw notFound('文件不存在或已被清理');
    return Buffer.from(blob.data);
  }
  const target = path.join(uploadRoot(), storedName);
  try {
    return await fs.readFile(target);
  } catch {
    throw notFound('文件不存在或已被清理');
  }
}

export async function deleteUpload(storedName: string): Promise<void> {
  assertSafeStoredName(storedName);
  const driver = storageDriver();
  if (driver === 's3') {
    const { deleteObject } = await import('./s3');
    await deleteObject(storedName);
    return;
  }
  if (driver === 'db') {
    await prisma.fileBlob.deleteMany({ where: { key: `uploads/${storedName}` } });
    return;
  }
  const target = path.join(uploadRoot(), storedName);
  await fs.rm(target, { force: true });
}

/**
 * Generic durable blob storage used by backups (and anything not tied to an
 * upload record). `key` is a stable path such as `backups/backup-....json`.
 */
export async function saveBlob(key: string, buffer: Buffer, mimeType = 'application/octet-stream'): Promise<void> {
  const driver = storageDriver();
  if (driver === 'db') {
    await prisma.fileBlob.upsert({
      where: { key },
      create: { key, mimeType, size: buffer.byteLength, data: buffer },
      update: { mimeType, size: buffer.byteLength, data: buffer }
    });
    return;
  }
  if (driver === 's3') {
    const { putObject } = await import('./s3');
    await putObject(key, buffer, mimeType);
    return;
  }
  const target = path.join(backupRoot(), key);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, buffer);
}

export async function readBlob(key: string): Promise<Buffer> {
  const driver = storageDriver();
  if (driver === 'db') {
    const blob = await prisma.fileBlob.findUnique({ where: { key } });
    if (!blob) throw notFound('文件不存在或已被清理');
    return Buffer.from(blob.data);
  }
  if (driver === 's3') {
    const { getObject } = await import('./s3');
    return getObject(key);
  }
  try {
    return await fs.readFile(path.join(backupRoot(), key));
  } catch {
    throw notFound('文件不存在或已被清理');
  }
}

export async function deleteBlob(key: string): Promise<void> {
  const driver = storageDriver();
  if (driver === 'db') {
    await prisma.fileBlob.deleteMany({ where: { key } });
    return;
  }
  if (driver === 's3') {
    const { deleteObject } = await import('./s3');
    await deleteObject(key);
    return;
  }
  await fs.rm(path.join(backupRoot(), key), { force: true });
}

export function guessContentTypeFromName(name: string): string {
  const ext = path.extname(name).toLowerCase();
  const found = Object.entries(EXT_BY_MIME).find(([, e]) => e === ext);
  return found?.[0] ?? 'application/octet-stream';
}
