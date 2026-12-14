import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { requireEnv } from './env.js';

const QR_VERSION_PREFIX = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;

export interface QrPayloadData {
  kode: string;
  qrVersi: number;
}

/**
 * Mengonversi QR_KEY (64-char hex atau base64 32-byte) menjadi Buffer 32 byte.
 */
export function parseQrKey(rawKey?: string): Buffer {
  const keyText = (rawKey ?? requireEnv('QR_KEY')).trim();

  if (/^[0-9a-fA-F]{64}$/.test(keyText)) {
    return Buffer.from(keyText, 'hex');
  }

  const b64 = Buffer.from(keyText, 'base64');
  if (b64.length === 32) {
    return b64;
  }

  throw new Error('QR_KEY harus berupa 32-byte (64 karakter hex atau base64 32-byte).');
}

/**
 * Mengenkripsi payload "{kode}|{qr_versi}" dengan AES-256-GCM dan IV acak.
 */
export function encryptQrPayload(kode: string, qrVersi: number, rawKey?: string): string {
  if (!/^ZC-[A-Z0-9]{6}$/.test(kode)) {
    throw new Error('Kode member untuk QR tidak valid.');
  }
  if (!Number.isInteger(qrVersi) || qrVersi < 1) {
    throw new Error('Versi QR tidak valid.');
  }

  const key = parseQrKey(rawKey);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const plaintext = `${kode}|${qrVersi}`;

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    QR_VERSION_PREFIX,
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

/**
 * Mendekripsi payload QR; mengembalikan null jika format rusak, kunci salah, atau dimodifikasi.
 */
export function decryptQrPayload(token: string, rawKey?: string): QrPayloadData | null {
  if (typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 4 || parts[0] !== QR_VERSION_PREFIX) {
    return null;
  }

  try {
    const key = parseQrKey(rawKey);
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');

    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES || ciphertext.length === 0) {
      return null;
    }

    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      'utf8'
    );

    const match = decrypted.match(/^(ZC-[A-Z0-9]{6})\|(\d+)$/);
    if (!match) return null;

    const qrVersi = Number(match[2]);
    if (!Number.isInteger(qrVersi) || qrVersi < 1) return null;

    return { kode: match[1], qrVersi };
  } catch {
    return null;
  }
}
