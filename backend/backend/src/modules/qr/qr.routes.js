import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth } from '../../middleware/auth.js';
import { issueQrPass, qrDataUrl, tokenFromPass } from '../../services/qr.service.js';

const r = Router();

r.get('/teams/:teamId/qr-pass', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const pass = await prisma.qrPass.findUnique({ where: { teamId: parseId(req.params.teamId) } });
  if (!pass) throw new HttpError(404, 'This team has no QR pass', 'NOT_FOUND');
  const token = tokenFromPass(pass);
  res.json(ok({ isActive: pass.isActive, issuedAt: pass.issuedAt, revokedAt: pass.revokedAt, token, qr: token ? await qrDataUrl(token) : null }));
}));

// Regenerate (new token, old one stops working) or revoke.
r.post('/teams/:teamId/qr-pass', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const teamId = parseId(req.params.teamId);
  const { action } = z.object({ action: z.enum(['regenerate', 'revoke']).default('regenerate') }).parse(req.body ?? {});
  const team = await prisma.team.findUnique({ where: { id: teamId }, include: { checkIn: true } });
  if (!team) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
  if (team.registrationStatus !== 'APPROVED') throw new HttpError(409, 'Only approved teams have QR passes', 'NOT_APPROVED');
  if (action === 'revoke') {
    await prisma.qrPass.updateMany({ where: { teamId }, data: { isActive: false, revokedAt: new Date() } });
    return res.json(ok({ isActive: false }));
  }
  const token = await prisma.$transaction((tx) => issueQrPass(tx, teamId));
  res.json(ok({ isActive: true, token, qr: await qrDataUrl(token) }));
}));
export default r;
