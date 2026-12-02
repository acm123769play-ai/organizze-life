import { describe, expect, it } from 'vitest';
import { generateRecoveryKey, hashPassword, normalizeRecoveryKey, verifyPassword } from './crypto';

describe('crypto & recovery key', () => {
  it('generates formatted recovery keys and verifies PBKDF2 hashes', async () => {
    const key = generateRecoveryKey();
    expect(key).toMatch(/^OL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    const { hash, salt, iterations } = await hashPassword(normalizeRecoveryKey(key));
    expect(await verifyPassword(normalizeRecoveryKey(` ${key.toLowerCase()} `), hash, salt, iterations)).toBe(true);
    expect(await verifyPassword('OL-WRONG-0000-0000-0000', hash, salt, iterations)).toBe(false);
  });
});
