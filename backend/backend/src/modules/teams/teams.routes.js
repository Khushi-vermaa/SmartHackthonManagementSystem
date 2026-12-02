import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId, pageParams } from '../../utils/http.js';
import { requireAuth } from '../../middleware/auth.js';
import { lookupLimiter, publicWriteLimiter } from '../../middleware/rateLimit.js';
import { upload, verifyPptSignature, removeFile } from '../../middleware/upload.js';
import { registerSchema } from './teams.schemas.js';
import { registerTeam, verifyLeader } from './teams.service.js';
import { allocateTeam, allocInclude, releaseAllocation, seatLabel } from '../../services/allocation.service.js';
import { issueQrPass, qrDataUrl, tokenFromPass } from '../../services/qr.service.js';

const r = Router();

// ---- Public: register a whole team through its leader (multipart: `data` JSON + `ppt` file) ----
r.post('/events/:eventId/teams', publicWriteLimiter, upload.single('ppt'), asyncHandler(async (req, res) => {
  const file = req.file;
  try {
    if (!file) throw new HttpError(400, 'Please attach your presentation (.ppt or .pptx)', 'FILE_REQUIRED');
    verifyPptSignature(file);
    let raw;
    try { raw = JSON.parse(req.body.data || '{}'); } catch { throw new HttpError(400, 'Malformed registration data', 'BAD_JSON'); }
    const data = registerSchema.parse(raw);
    const team = await registerTeam(parseId(req.params.eventId, 'event id'), data, file);
    res.status(201).json(ok({ registrationCode: team.registrationCode, teamName: team.teamName, status: team.registrationStatus }));
  } catch (e) {
    removeFile(file?.filename); // never keep files from failed registrations
    throw e;
  }
}));

// ---- Public: status lookup (code + leader email) ----
r.get('/teams/registration-status/:code', lookupLimiter, asyncHandler(async (req, res) => {
  const team = await verifyLeader(req.params.code, req.query.email, {
    event: { select: { id: true, name: true, venue: true, startDate: true, maxTeamSize: true } },
    members: { include: { college: { select: { name: true } }, coupons: true } },
    allocation: { include: allocInclude }, qrPass: true, checkIn: true,
    project: { select: { projectTitle: true } },
    notifications: { orderBy: { createdAt: 'desc' }, take: 10 },
  });
  const approved = team.registrationStatus === 'APPROVED';
  const token = approved ? tokenFromPass(team.qrPass) : null;
  res.json(ok({
    registrationCode: team.registrationCode, teamName: team.teamName, status: team.registrationStatus,
    reviewNote: team.registrationStatus === 'REJECTED' ? team.reviewNote : null,
    event: team.event, projectTitle: team.project?.projectTitle, lookingForMembers: team.lookingForMembers,
    seat: approved ? seatLabel(team.allocation) : null,
    qr: token ? await qrDataUrl(token) : null,
    checkedIn: !!team.checkIn,
    members: team.members.map((m) => ({
      id: m.id, name: m.name, college: m.college.name, isLeader: m.isLeader,
      coupons: team.checkIn ? m.coupons.map((c) => ({ type: c.type, code: c.code, status: c.status })) : [],
    })),
    notifications: team.notifications.map((n) => ({ id: n.id, title: n.title, message: n.message, createdAt: n.createdAt })),
  }));
}));

// ---- Organizer: list / detail ----
const listTeams = asyncHandler(async (req, res) => {
  const { page, pageSize, skip, take } = pageParams(req.query);
  const { q, status, checkedIn, college } = req.query;
  const eventId = req.params.eventId || req.query.eventId;
  const where = {
    ...(eventId && { eventId: parseId(eventId, 'event id') }),
    ...(['PENDING', 'APPROVED', 'REJECTED'].includes(status) && { registrationStatus: status }),
    ...(q && { OR: [{ teamName: { contains: String(q) } }, { registrationCode: { contains: String(q) } }] }),
    ...(checkedIn === 'true' && { checkIn: { isNot: null } }),
    ...(checkedIn === 'false' && { checkIn: { is: null } }),
    ...(college && { members: { some: { college: { name: { contains: String(college) } } } } }),
  };
  const [total, rows] = await Promise.all([
    prisma.team.count({ where }),
    prisma.team.findMany({
      where, skip, take, orderBy: { createdAt: 'desc' },
      include: {
        event: { select: { id: true, name: true } },
        members: { select: { id: true, name: true, isLeader: true, college: { select: { name: true } } } },
        allocation: { include: allocInclude }, checkIn: { select: { checkedInAt: true } },
        result: { select: { result: true, isPublished: true } }, project: { select: { projectTitle: true } },
      },
    }),
  ]);
  res.json(ok(rows.map((t) => ({ ...t, seat: seatLabel(t.allocation) })), { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }));
});
r.get('/events/:eventId/teams', requireAuth('ORGANIZER'), listTeams);
r.get('/teams', requireAuth('ORGANIZER'), listTeams);

r.get('/teams/:id(\\d+)', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const t = await prisma.team.findUnique({
    where: { id: parseId(req.params.id) },
    include: {
      event: true, project: true, allocation: { include: allocInclude }, qrPass: { select: { isActive: true, issuedAt: true, revokedAt: true } },
      checkIn: { include: { volunteer: { select: { name: true } } } }, result: true, reviewedBy: { select: { name: true } },
      members: { include: { college: { select: { name: true } } } },
    },
  });
  if (!t) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
  res.json(ok({ ...t, seat: seatLabel(t.allocation) }));
}));

// ---- Organizer: approve (allocate seat + issue QR in ONE transaction) ----
r.patch('/teams/:id(\\d+)/approve', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { workstationId } = z.object({ workstationId: z.coerce.number().int().positive().optional() }).parse(req.body ?? {});
  const out = await prisma.$transaction(async (tx) => {
    const team = await tx.team.findUnique({ where: { id }, include: { allocation: true, event: true } });
    if (!team) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
    if (team.registrationStatus === 'APPROVED') throw new HttpError(409, 'Team is already approved', 'ALREADY_APPROVED');
    if (team.event.status === 'COMPLETED') throw new HttpError(409, 'This event is completed', 'EVENT_COMPLETED');
    // If no seat is free this throws, the whole transaction rolls back and the team simply stays PENDING.
    const allocation = team.allocation ?? (await allocateTeam(tx, team, req.user.id, workstationId));
    const token = await issueQrPass(tx, id);
    await tx.team.update({ where: { id }, data: { registrationStatus: 'APPROVED', reviewedById: req.user.id, reviewedAt: new Date(), reviewNote: null } });
    await tx.notification.create({ data: { teamId: id, title: 'Registration approved', message: 'Your team is approved. Open the status page to see your seat and QR pass.', type: 'APPROVAL' } });
    return { allocation: team.allocation ? await tx.roomAllocation.findUnique({ where: { teamId: id }, include: allocInclude }) : allocation, token };
  });
  res.json(ok({ status: 'APPROVED', seat: seatLabel(out.allocation), token: out.token, qr: await qrDataUrl(out.token) }));
}));

r.patch('/teams/:id(\\d+)/reject', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { reason } = z.object({ reason: z.string().trim().min(5, 'Please give a reason (at least 5 characters)').max(1000) }).parse(req.body);
  await prisma.$transaction(async (tx) => {
    const team = await tx.team.findUnique({ where: { id }, include: { checkIn: true } });
    if (!team) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
    if (team.checkIn) throw new HttpError(409, 'A checked-in team cannot be rejected', 'ALREADY_CHECKED_IN');
    await releaseAllocation(tx, id); // frees the seat
    await tx.qrPass.updateMany({ where: { teamId: id }, data: { isActive: false, revokedAt: new Date() } });
    await tx.team.update({ where: { id }, data: { registrationStatus: 'REJECTED', reviewedById: req.user.id, reviewedAt: new Date(), reviewNote: reason } });
    await tx.notification.create({ data: { teamId: id, title: 'Registration rejected', message: reason, type: 'REJECTION' } });
  });
  res.json(ok({ status: 'REJECTED' }));
}));

export default r;
