import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;
const SCRYPT_PARAMS = Object.freeze({
  N: 16384,
  r: 8,
  p: 1,
});

function ensurePassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Password must be a non-empty string');
  }

  return password;
}

export async function hashPassword(password) {
  const value = ensurePassword(password);
  const salt = randomBytes(16).toString('hex');
  const derivedKey = await scrypt(value, salt, KEY_LENGTH, SCRYPT_PARAMS);

  return [
    'scrypt',
    SCRYPT_PARAMS.N,
    SCRYPT_PARAMS.r,
    SCRYPT_PARAMS.p,
    salt,
    Buffer.from(derivedKey).toString('hex'),
  ].join('$');
}

export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || storedHash.length === 0) {
    return false;
  }

  try {
    const [algorithm, rawN, rawR, rawP, salt, hash] = storedHash.split('$');

    if (algorithm !== 'scrypt' || !salt || !hash) {
      return false;
    }

    const N = Number(rawN);
    const r = Number(rawR);
    const p = Number(rawP);

    if ([N, r, p].some((value) => !Number.isFinite(value) || value <= 0)) {
      return false;
    }

    const expectedHash = Buffer.from(hash, 'hex');
    const derivedKey = Buffer.from(
      await scrypt(ensurePassword(password), salt, expectedHash.length, { N, r, p }),
    );

    if (derivedKey.length !== expectedHash.length) {
      return false;
    }

    return timingSafeEqual(derivedKey, expectedHash);
  } catch {
    return false;
  }
}
