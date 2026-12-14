import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { requireEnv } from './env.js';

export const BCRYPT_COST = 10;
export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 5;

export const CUSTOMER_COOKIE_NAME = 'zc_customer_session';
export const OWNER_COOKIE_NAME = 'zc_owner_session';
export const CUSTOMER_TTL_SECONDS = 24 * 60 * 60; // 24 jam
export const OWNER_TTL_SECONDS = 8 * 60 * 60; // 8 jam

export interface CustomerSession {
  memberId: string;
  kode: string;
}

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{6}$/.test(pin);
}

export function normalizeMemberCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  if (/^ZC-[A-Z0-9]{6}$/.test(cleaned)) return cleaned;
  if (/^[A-Z0-9]{6}$/.test(cleaned)) return `ZC-${cleaned}`;
  return null;
}

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, BCRYPT_COST);
}

export async function verifyPin(pin: string, pinHash: string): Promise<boolean> {
  return bcrypt.compare(pin, pinHash);
}

export function isLockedOut(
  pinTerkunciSampai: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!pinTerkunciSampai) return false;
  const lockedUntil = new Date(pinTerkunciSampai);
  return !Number.isNaN(lockedUntil.getTime()) && lockedUntil.getTime() > now.getTime();
}

export function nextLockoutState(
  currentAttempts: number,
  now: Date = new Date()
): {
  pin_gagal: number;
  pin_terkunci_sampai: string | null;
  locked: boolean;
} {
  const attempts = currentAttempts + 1;
  if (attempts >= MAX_PIN_ATTEMPTS) {
    const lockedUntil = new Date(now.getTime() + LOCKOUT_MINUTES * 60 * 1000);
    return {
      pin_gagal: 0,
      pin_terkunci_sampai: lockedUntil.toISOString(),
      locked: true,
    };
  }
  return {
    pin_gagal: attempts,
    pin_terkunci_sampai: null,
    locked: false,
  };
}

function getSecretKey(envName: 'JWT_SECRET_CUSTOMER' | 'JWT_SECRET_OWNER'): Uint8Array {
  return new TextEncoder().encode(requireEnv(envName));
}

export async function signCustomerToken(session: CustomerSession): Promise<string> {
  return new SignJWT({
    role: 'customer',
    memberId: session.memberId,
    kode: session.kode,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${CUSTOMER_TTL_SECONDS}s`)
    .sign(getSecretKey('JWT_SECRET_CUSTOMER'));
}

export async function verifyCustomerToken(token: string): Promise<CustomerSession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey('JWT_SECRET_CUSTOMER'));
    if (
      payload.role !== 'customer' ||
      typeof payload.memberId !== 'string' ||
      typeof payload.kode !== 'string'
    ) {
      return null;
    }
    return { memberId: payload.memberId, kode: payload.kode };
  } catch {
    return null;
  }
}

export async function signOwnerToken(): Promise<string> {
  return new SignJWT({ role: 'owner' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${OWNER_TTL_SECONDS}s`)
    .sign(getSecretKey('JWT_SECRET_OWNER'));
}

export async function verifyOwnerToken(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey('JWT_SECRET_OWNER'));
    return payload.role === 'owner';
  } catch {
    return false;
  }
}

function isSecureCookieEnv(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
}

export function buildSessionCookie(name: string, token: string, maxAgeSeconds: number): string {
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (isSecureCookieEnv()) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearCookie(name: string): string {
  const parts = [
    `${name}=`,
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (isSecureCookieEnv()) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}
