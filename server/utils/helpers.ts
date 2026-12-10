import crypto from 'crypto';

/**
 * Recursively strips keys starting with '$' or containing '.' to block NoSQL operator injection
 * and strips prototype-pollution keys (__proto__, constructor, prototype).
 */
export function sanitizePayload<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') return input.trim() as unknown as T;
  if (Array.isArray(input)) {
    return input.map((item) => sanitizePayload(item)) as unknown as T;
  }
  if (typeof input === 'object' && !(input instanceof Date)) {
    const clean: Record<string, any> = {};
    for (const [key, val] of Object.entries(input as Record<string, any>)) {
      if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      clean[key] = sanitizePayload(val);
    }
    return clean as T;
  }
  return input;
}

export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function generateCode(prefix: string, seq?: number): string {
  const year = new Date().getFullYear();
  if (typeof seq === 'number') {
    return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
  }
  const rand = crypto.randomInt(1000, 9999);
  const stamp = Date.now().toString().slice(-4);
  return `${prefix}-${year}-${stamp}${rand}`.slice(0, 18);
}

export function parsePagination(query: Record<string, any>) {
  const page = Math.max(1, parseInt(String(query.page || '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(query.limit || '15'), 10) || 15));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export function calculateAge(dob: string | Date): number {
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function timesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  const a1 = timeToMinutes(startA);
  const a2 = timeToMinutes(endA);
  const b1 = timeToMinutes(startB);
  const b2 = timeToMinutes(endB);
  return a1 < b2 && b1 < a2;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function pickFields<T extends Record<string, any>>(obj: Record<string, any>, allowed: string[]): Partial<T> {
  const out: Record<string, any> = {};
  for (const key of allowed) {
    if (obj[key] !== undefined) {
      out[key] = obj[key];
    }
  }
  return out as Partial<T>;
}
