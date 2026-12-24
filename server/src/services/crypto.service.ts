import crypto from 'node:crypto';
import { env } from '../config/env.js';

const KEY_MATERIAL = process.env.DATA_ENCRYPTION_KEY || env.JWT_ACCESS_SECRET;
const AES_KEY = crypto.createHash('sha256').update(KEY_MATERIAL).digest();

/** Encrypts sensitive strings (bank account numbers, gov IDs) at rest with AES-256-GCM. */
export function encryptSensitive(plainText: string): string {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', AES_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitive(payload: string): string {
  if (!payload || !payload.includes(':')) return '';
  const [ivHex, tagHex, dataHex] = payload.split(':');
  const decipher = crypto.createDecipheriv('aes-256-gcm', AES_KEY, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

export function maskTail(value?: string, visible = 4): string {
  if (!value) return '—';
  const clean = String(value).replace(/\s+/g, '');
  if (clean.length <= visible) return '*'.repeat(clean.length);
  return `${'*'.repeat(Math.max(4, clean.length - visible))}${clean.slice(-visible)}`;
}

export function hashTrackingToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateTrackingToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function generateApplicantId(): string {
  const now = new Date();
  const ym = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `GDP-${ym}-${rand}`;
}
