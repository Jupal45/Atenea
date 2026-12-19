/**
 * Deterministic seeded PRNG (Mulberry32) paired with FNV-1a string hashing.
 * Ensures the Student Exam PDF and separate Teacher Answer Key PDF always
 * produce 100% identical versions and answers for the same seed.
 */
export function hashSeedString(input: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createSeededRng(seedInput: string | number): () => number {
  let state = typeof seedInput === 'number' ? seedInput >>> 0 : hashSeedString(seedInput);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(rng: () => number, min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateRandomSeed(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i += 1) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < buf.length; i += 1) {
    out += chars[buf[i] % chars.length];
  }
  return out;
}

export function formatVersionCode(index: number): string {
  return `V-${String(index + 1).padStart(2, '0')}`;
}

const ID_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a deterministic 5-character alphanumeric ID code for a specific
 * exam + seed + version index so every printed cover, bubble sheet, and teacher
 * answer key can be linked unambiguously without collisions across versions.
 */
export function generateVersionIdCode(
  seed: string,
  examId: string,
  versionIndex: number
): string {
  const rng = createSeededRng(`ID5::${seed}::${examId}::${versionIndex}`);
  let out = '';
  for (let i = 0; i < 5; i += 1) {
    out += ID_CODE_ALPHABET[Math.floor(rng() * ID_CODE_ALPHABET.length)];
  }
  return out;
}

