import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '../config/env.js';

const DEFAULT_ALGORITHM = 'HS256';
const TIME_UNITS_IN_SECONDS = Object.freeze({
  s: 1,
  m: 60,
  h: 60 * 60,
  d: 60 * 60 * 24,
});

function encodeBase64Url(value) {
  const input =
    typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value);

  return Buffer.from(input).toString('base64url');
}

function decodeJsonSegment(segment) {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

function parseExpiresIn(expiresIn) {
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn) && expiresIn > 0) {
    return expiresIn;
  }

  if (typeof expiresIn !== 'string') {
    throw new Error('Unsupported JWT expiration format');
  }

  const normalizedValue = expiresIn.trim();

  if (/^\d+$/.test(normalizedValue)) {
    return Number(normalizedValue);
  }

  const match = normalizedValue.match(/^(\d+)([smhd])$/i);

  if (!match) {
    throw new Error('Unsupported JWT expiration format');
  }

  const [, rawAmount, rawUnit] = match;
  return Number(rawAmount) * TIME_UNITS_IN_SECONDS[rawUnit.toLowerCase()];
}

function sign(input, secret) {
  return createHmac('sha256', secret).update(input).digest();
}

export function signJwt(payload, options = {}) {
  const secret = options.secret ?? env.jwtSecret;
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresIn = parseExpiresIn(options.expiresIn ?? env.jwtExpiresIn);
  const header = { alg: DEFAULT_ALGORITHM, typ: 'JWT' };
  const tokenPayload = {
    ...payload,
    iat: issuedAt,
    exp: issuedAt + expiresIn,
  };

  const encodedHeader = encodeBase64Url(header);
  const encodedPayload = encodeBase64Url(tokenPayload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = sign(signingInput, secret).toString('base64url');

  return `${signingInput}.${signature}`;
}

export function verifyJwt(token, options = {}) {
  const secret = options.secret ?? env.jwtSecret;

  if (typeof token !== 'string' || token.trim() === '') {
    throw new Error('JWT is required');
  }

  const segments = token.split('.');

  if (segments.length !== 3) {
    throw new Error('JWT has invalid format');
  }

  const [encodedHeader, encodedPayload, encodedSignature] = segments;
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = sign(signingInput, secret);
  const actualSignature = Buffer.from(encodedSignature, 'base64url');

  if (
    actualSignature.length !== expectedSignature.length ||
    !timingSafeEqual(actualSignature, expectedSignature)
  ) {
    throw new Error('JWT signature is invalid');
  }

  const header = decodeJsonSegment(encodedHeader);

  if (header.alg !== DEFAULT_ALGORITHM) {
    throw new Error('JWT algorithm is invalid');
  }

  const payload = decodeJsonSegment(encodedPayload);
  const currentTimestamp = Math.floor(Date.now() / 1000);

  if (payload.nbf && currentTimestamp < payload.nbf) {
    throw new Error('JWT is not active yet');
  }

  if (!payload.exp || currentTimestamp >= payload.exp) {
    throw new Error('JWT has expired');
  }

  return payload;
}
