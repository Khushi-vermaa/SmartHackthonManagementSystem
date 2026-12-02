import QRCode from 'qrcode';
import { newNonce, makeQrToken, sha256 } from '../utils/crypto.js';

/** Create or replace the single QR pass of a team. Returns the raw token (shown once / rendered as QR). */
export async function issueQrPass(tx, teamId) {
  const nonce = newNonce();
  const token = makeQrToken(teamId, nonce);
  const data = { nonce, tokenHash: sha256(token), isActive: true, issuedAt: new Date(), revokedAt: null };
  await tx.qrPass.upsert({ where: { teamId }, update: data, create: { teamId, ...data } });
  return token;
}

export const qrDataUrl = (token) => QRCode.toDataURL(token, { margin: 2, width: 320, errorCorrectionLevel: 'M' });

/** Re-derive the token of an active pass so the verified team (or organizer) can see its QR again. */
export const tokenFromPass = (pass) => (pass && pass.isActive ? makeQrToken(pass.teamId, pass.nonce) : null);
