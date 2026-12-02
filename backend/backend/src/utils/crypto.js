import crypto from 'node:crypto';
import { env } from '../config/env.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid misreading

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const newRegistrationCode = () =>
  'SH-' + Array.from(crypto.randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join('');
export const newCouponCode = (type) =>
  `${type === 'FOOD' ? 'FD' : 'WF'}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
export const newNonce = () => crypto.randomBytes(16).toString('hex');

// The QR token is an HMAC of (teamId, nonce) with a server secret: unguessable, carries no personal data,
// and can be re-derived for the verified team without storing it. Only its SHA-256 hash is in the database.
export const makeQrToken = (teamId, nonce) =>
  crypto.createHmac('sha256', env.QR_SECRET).update(`${teamId}:${nonce}`).digest('base64url');

export function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
