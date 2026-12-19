import type { AuthRecord } from '../types/exam';

const AUTH_STORAGE_KEY = 'apeironite.auth.v1';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const saltBytes = hexToBytes(saltHex);
  const pwdBytes = enc.encode(password);
  const combined = new Uint8Array(saltBytes.length + pwdBytes.length);
  combined.set(saltBytes, 0);
  combined.set(pwdBytes, saltBytes.length);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', combined);
    return bytesToHex(new Uint8Array(digest));
  }

  // Fallback non-WebCrypto environments (only for legacy contexts)
  let h1 = 0xdeadbeef ^ combined.length;
  let h2 = 0x41c6ce57 ^ combined.length;
  for (let i = 0; i < combined.length; i += 1) {
    h1 = Math.imul(h1 ^ combined[i], 2654435761);
    h2 = Math.imul(h2 ^ combined[i], 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function loadAuthRecord(): AuthRecord | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthRecord;
    if (parsed && typeof parsed.hashHex === 'string' && typeof parsed.saltHex === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function createOrUpdatePassword(password: string): Promise<AuthRecord> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await hashPassword(password, saltHex);
  const record: AuthRecord = {
    saltHex,
    hashHex,
    createdAt: new Date().toISOString(),
  };
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(record));
  return record;
}

export async function verifyPassword(password: string, record: AuthRecord): Promise<boolean> {
  const candidate = await hashPassword(password, record.saltHex);
  if (candidate.length !== record.hashHex.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i += 1) {
    diff |= candidate.charCodeAt(i) ^ record.hashHex.charCodeAt(i);
  }
  return diff === 0;
}

export function saveAuthRecord(record: AuthRecord): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(record));
}

export function clearAuthRecord(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}


