import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth, assertEventAccess } from '../../middleware/auth.js';
import { sha256, newCouponCode } from '../../utils/crypto.js';
import { allocInclude, seatLabel } from '../../services/allocation.service.js';

const r = Router();
const allowedStatuses = env.CHECKIN_ALLOWED_STATUSES.split(',').map((s) => s.trim());

const teamInclude = {
  event: { select: { id: true, name: true, status: true } },
  members: { orderBy: { isLeader: 'desc' }, include: { college: { select: { name: true } }, coupons: true } },
  allocation: { include: allocInclude },
  checkIn: { include: { volunteer: { select: { name: true } } } },
};

// Volunteers never receive emails or phone numbers, only what they need at the desk.
const present = (team, alreadyCheckedIn) => ({
  alreadyCheckedIn,
  team: { id: team.id, teamName: team.teamName, registrationCode: team.registrationCode, event: team.event, seat: seatLabel(team.allocation) },
  checkIn: team.checkIn && { checkedInAt: team.checkIn.checkedInAt, by: team.checkIn.volunteer.name },
  members: team.members.map((m) => ({
    id: m.id, name: m.name, college: m.college.name, isLeader: m.isLeader,
    coupons: m.coupons.map((c) => ({ id: c.id, type: c.type, code: c.code, status: c.status })),
  })),
  couponSummary: { issued: team.members.reduce((n, m) => n + m.coupons.length, 0) },
});

r.post('/check-in/scan', requireAuth(), asyncHandler(async (req, res) => {
  const { token, eventId } = z.object({ token: z.string().trim().min(10).max(200), eventId: z.coerce.number().int().positive().optional() }).parse(req.body);

  const reject = async (status, code, message, evId) => {
    await prisma.scanLog.create({ data: { eventId: evId ?? eventId ?? null, volunteerId: req.user.id, outcome: code } }).catch(() => {});
    throw new HttpError(status, message, code);
  };

  // The backend verifies everything itself. The frontend's opinion is never trusted.
  const pass = await prisma.qrPass.findUnique({ where: { tokenHash: sha256(token) }, include: { team: { include: teamInclude } } });
  if (!pass) return reject(404, 'INVALID_PASS', 'This QR code is not recognised.');
  const team = pass.team;

  if (req.user.role !== 'ORGANIZER') {
    const assigned = await prisma.eventStaff.findUnique({ where: { eventId_staffUserId: { eventId: team.eventId, staffUserId: req.user.id } } });
    if (!assigned) return reject(403, 'NOT_ASSIGNED', 'This pass belongs to an event you are not assigned to.', team.eventId);
  }
  if (eventId && eventId !== team.eventId) return reject(409, 'WRONG_EVENT', 'This pass belongs to a different event.', team.eventId);
  if (!pass.isActive) return reject(409, 'REVOKED_PASS', 'This pass has been revoked. Send the team to the organizer desk.', team.eventId);
  if (team.registrationStatus !== 'APPROVED') return reject(409, 'NOT_APPROVED', 'This team is not approved.', team.eventId);
  if (!allowedStatuses.includes(team.event.status)) return reject(409, 'EVENT_NOT_ACTIVE', `Check-in is not open (event is ${team.event.status}).`, team.eventId);

  if (team.checkIn) return res.json(ok(present(team, true))); // repeat scan: show what exists, create nothing

  let already = false;
  try {
    await prisma.$transaction(async (tx) => {
      // UNIQUE(teamId) on CheckIn and UNIQUE(teamMemberId,type) on Coupon make duplicates impossible,
      // even if two volunteers scan at the same instant.
      await tx.checkIn.create({ data: { teamId: team.id, volunteerId: req.user.id } });
      await tx.coupon.createMany({
        data: team.members.flatMap((m) => ['FOOD', 'WIFI'].map((type) => ({ eventId: team.eventId, teamMemberId: m.id, type, code: newCouponCode(type) }))),
        skipDuplicates: true,
      });
    });
  } catch (e) {
    if (e.code !== 'P2002') throw e;
    already = true; // lost a race with another scan: that scan did the work
  }
  const fresh = await prisma.team.findUnique({ where: { id: team.id }, include: teamInclude });
  res.status(already ? 200 : 201).json(ok(present(fresh, already)));
}));

// Look a team up by registration code (volunteer desk search). Does not check anyone in.
r.get('/check-in/lookup', requireAuth(), asyncHandler(async (req, res) => {
  const code = String(req.query.code || '').trim().toUpperCase();
  if (!code) throw new HttpError(400, 'Enter a registration code', 'BAD_REQUEST');
  const team = await prisma.team.findUnique({ where: { registrationCode: code }, include: teamInclude });
  if (!team) throw new HttpError(404, 'No team with that registration code', 'NOT_FOUND');
  await assertEventAccess(req.user, team.eventId).catch(() => { throw new HttpError(404, 'No team with that registration code', 'NOT_FOUND'); });
  res.json(ok({ ...present(team, !!team.checkIn), status: team.registrationStatus }));
}));

r.get('/events/:eventId/check-ins', requireAuth(), asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  await assertEventAccess(req.user, eventId);
  const limit = Math.min(200, parseInt(req.query.limit) || 50);
  const [checkIns, failed] = await Promise.all([
    prisma.checkIn.findMany({
      where: { team: { eventId } }, orderBy: { checkedInAt: 'desc' }, take: limit,
      include: { team: { select: { teamName: true, registrationCode: true, allocation: { include: allocInclude }, _count: { select: { members: true } } } }, volunteer: { select: { name: true } } },
    }),
    req.user.role === 'ORGANIZER'
      ? prisma.scanLog.findMany({ where: { eventId }, orderBy: { createdAt: 'desc' }, take: 25, include: { volunteer: { select: { name: true } } } })
      : [],
  ]);
  res.json(ok({
    checkIns: checkIns.map((c) => ({ id: c.id, checkedInAt: c.checkedInAt, volunteer: c.volunteer.name, teamName: c.team.teamName, registrationCode: c.team.registrationCode, members: c.team._count.members, seat: seatLabel(c.team.allocation) })),
    failedScans: failed.map((f) => ({ id: f.id, outcome: f.outcome, volunteer: f.volunteer.name, createdAt: f.createdAt })),
  }));
}));
export default r;
