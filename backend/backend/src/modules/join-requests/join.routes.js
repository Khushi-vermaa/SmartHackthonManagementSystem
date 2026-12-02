import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth, optionalAuth } from '../../middleware/auth.js';
import { lookupLimiter, publicWriteLimiter } from '../../middleware/rateLimit.js';
import { findOrCreateCollege, addMemberToTeam } from '../../services/members.service.js';
import { verifyLeader } from '../teams/teams.service.js';
import { isRegistrationOpen } from '../events/events.routes.js';

const r = Router();

const applicant = z.object({
  applicantName: z.string().trim().min(2).max(100),
  applicantEmail: z.string().trim().toLowerCase().email(),
  applicantPhone: z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/, 'Invalid phone number').optional().or(z.literal('')),
  studentId: z.string().trim().min(2).max(50),
  collegeName: z.string().trim().min(2).max(150),
  skills: z.string().trim().min(2).max(500),
  preferredRole: z.string().trim().min(2).max(80),
});
const joinSchema = applicant.extend({ teamId: z.coerce.number().int().positive(), message: z.string().trim().max(500).optional() });

async function openEvent(eventId) {
  const e = await prisma.event.findUnique({ where: { id: eventId } });
  if (!e || e.status === 'DRAFT') throw new HttpError(404, 'Event not found', 'NOT_FOUND');
  if (!isRegistrationOpen(e)) throw new HttpError(409, 'Registration for this event is closed', 'REGISTRATION_CLOSED');
  return e;
}
const alreadyOnTeam = async (eventId, email, collegeId, studentId) =>
  prisma.teamMember.findFirst({ where: { eventId, OR: [{ email }, { collegeId, studentId }] } });

// ---- Public: teams that are looking for members (safe fields only: no codes, emails or phones) ----
r.get('/events/:eventId/looking-teams', asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const e = await prisma.event.findUnique({ where: { id: eventId } });
  if (!e) throw new HttpError(404, 'Event not found', 'NOT_FOUND');
  const teams = await prisma.team.findMany({
    where: { eventId, lookingForMembers: true, registrationStatus: { not: 'REJECTED' } },
    include: { members: { select: { skills: true, college: { select: { name: true } } } }, project: { select: { projectTitle: true } } },
  });
  res.json(ok(teams.filter((t) => t.members.length < e.maxTeamSize).map((t) => ({
    id: t.id, teamName: t.teamName, projectTitle: t.project?.projectTitle,
    memberCount: t.members.length, spotsLeft: e.maxTeamSize - t.members.length,
    colleges: [...new Set(t.members.map((m) => m.college.name))],
    skills: [...new Set(t.members.flatMap((m) => m.skills.split(',').map((s) => s.trim()).filter(Boolean)))].slice(0, 12),
  }))));
}));

// ---- Public: ask to join a team ----
r.post('/events/:eventId/join-requests', publicWriteLimiter, asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const d = joinSchema.parse(req.body);
  const event = await openEvent(eventId);
  const team = await prisma.team.findFirst({ where: { id: d.teamId, eventId, lookingForMembers: true, registrationStatus: { not: 'REJECTED' } }, include: { _count: { select: { members: true } } } });
  if (!team) throw new HttpError(404, 'That team is not looking for members', 'NOT_FOUND');
  if (team._count.members >= event.maxTeamSize) throw new HttpError(409, 'That team is already full', 'TEAM_FULL');
  const college = await findOrCreateCollege(prisma, d.collegeName);
  if (await alreadyOnTeam(eventId, d.applicantEmail, college.id, d.studentId)) throw new HttpError(409, 'You are already part of a team in this event', 'DUPLICATE_MEMBER');
  try {
    const created = await prisma.teamJoinRequest.create({
      data: { eventId, teamId: team.id, applicantName: d.applicantName, applicantEmail: d.applicantEmail, applicantPhone: d.applicantPhone || null, studentId: d.studentId, collegeId: college.id, skills: d.skills, preferredRole: d.preferredRole, message: d.message },
    });
    await prisma.notification.create({ data: { teamId: team.id, title: 'New join request', message: `${d.applicantName} asked to join your team as ${d.preferredRole}.`, type: 'JOIN_REQUEST' } });
    res.status(201).json(ok({ id: created.id, status: created.status }));
  } catch (e) {
    if (e.code === 'P2002') throw new HttpError(409, 'You already sent a request to this team', 'DUPLICATE_REQUEST');
    throw e;
  }
}));

// ---- Public: an applicant checks the status of their own requests (in-app status message) ----
r.get('/events/:eventId/my-requests', lookupLimiter, asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const email = String(req.query.email || '').trim().toLowerCase();
  if (!email) throw new HttpError(400, 'Enter your email', 'BAD_REQUEST');
  const [joins, individual] = await Promise.all([
    prisma.teamJoinRequest.findMany({ where: { eventId, applicantEmail: email }, include: { team: { select: { teamName: true } } }, orderBy: { createdAt: 'desc' } }),
    prisma.individualParticipationRequest.findUnique({ where: { eventId_applicantEmail: { eventId, applicantEmail: email } } }),
  ]);
  res.json(ok({
    joinRequests: joins.map((j) => ({ id: j.id, teamName: j.team.teamName, status: j.status, createdAt: j.createdAt })),
    individualRequest: individual && { status: individual.status, createdAt: individual.createdAt },
  }));
}));

// ---- Team leader tools (registration code + leader email) ----
const leaderGuard = z.object({ registrationCode: z.string().min(3), email: z.string().min(3) });
r.get('/team-lookup/:code/join-requests', lookupLimiter, asyncHandler(async (req, res) => {
  const team = await verifyLeader(req.params.code, req.query.email);
  const rows = await prisma.teamJoinRequest.findMany({ where: { teamId: team.id }, include: { college: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
  res.json(ok(rows.map((j) => ({ id: j.id, name: j.applicantName, college: j.college.name, skills: j.skills, preferredRole: j.preferredRole, message: j.message, status: j.status }))));
}));
r.patch('/team-lookup/:code/looking', lookupLimiter, asyncHandler(async (req, res) => {
  const team = await verifyLeader(req.params.code, req.body.email);
  const { value } = z.object({ value: z.boolean() }).parse(req.body);
  await prisma.team.update({ where: { id: team.id }, data: { lookingForMembers: value } });
  res.json(ok({ lookingForMembers: value }));
}));

// ---- Organizer list ----
r.get('/events/:eventId/join-requests', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const where = { eventId: parseId(req.params.eventId), ...(req.query.status && { status: String(req.query.status) }) };
  res.json(ok(await prisma.teamJoinRequest.findMany({ where, orderBy: { createdAt: 'desc' }, include: { team: { select: { teamName: true, registrationCode: true } }, college: { select: { name: true } } } })));
}));

// ---- Decide a join request: the organizer, OR the team's own leader, must confirm. Acceptance adds the member. ----
r.patch('/join-requests/:id', optionalAuth, asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { status, note } = z.object({ status: z.enum(['ACCEPTED', 'REJECTED', 'CANCELLED']), note: z.string().max(300).optional() }).parse(req.body);
  const jr = await prisma.teamJoinRequest.findUnique({ where: { id }, include: { team: true } });
  if (!jr) throw new HttpError(404, 'Join request not found', 'NOT_FOUND');

  const organizer = req.user?.role === 'ORGANIZER';
  if (!organizer) {
    const g = leaderGuard.parse({ registrationCode: req.body.registrationCode, email: req.body.email });
    const team = await verifyLeader(g.registrationCode, g.email);
    if (team.id !== jr.teamId) throw new HttpError(403, 'This request belongs to another team', 'FORBIDDEN');
    if (status === 'CANCELLED') throw new HttpError(403, 'Only organizers can cancel requests', 'FORBIDDEN');
  }
  if (jr.status !== 'PENDING') throw new HttpError(409, `This request is already ${jr.status.toLowerCase()}`, 'ALREADY_DECIDED');

  await prisma.$transaction(async (tx) => {
    if (status === 'ACCEPTED') {
      await addMemberToTeam(tx, jr.teamId, { name: jr.applicantName, email: jr.applicantEmail, phone: jr.applicantPhone, studentId: jr.studentId, collegeId: jr.collegeId, skills: jr.skills });
    }
    await tx.teamJoinRequest.update({ where: { id }, data: { status, reviewedAt: new Date(), reviewedById: organizer ? req.user.id : null } });
    await tx.notification.create({ data: { teamId: jr.teamId, title: `Join request ${status.toLowerCase()}`, message: `${jr.applicantName}: ${note || status.toLowerCase()}`, type: 'JOIN_DECISION' } });
  });
  res.json(ok({ id, status }));
}));

// ---- Individual participation ----
r.post('/events/:eventId/individual-requests', publicWriteLimiter, asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const d = applicant.parse(req.body);
  await openEvent(eventId);
  const college = await findOrCreateCollege(prisma, d.collegeName);
  if (await alreadyOnTeam(eventId, d.applicantEmail, college.id, d.studentId)) throw new HttpError(409, 'You are already part of a team in this event', 'DUPLICATE_MEMBER');
  try {
    const row = await prisma.individualParticipationRequest.create({
      data: { eventId, applicantName: d.applicantName, applicantEmail: d.applicantEmail, applicantPhone: d.applicantPhone || null, studentId: d.studentId, collegeId: college.id, skills: d.skills, preferredRole: d.preferredRole },
    });
    res.status(201).json(ok({ id: row.id, status: row.status }));
  } catch (e) {
    if (e.code === 'P2002') throw new HttpError(409, 'You already registered your interest for this event', 'DUPLICATE_REQUEST');
    throw e;
  }
}));

r.get('/events/:eventId/individual-requests', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  res.json(ok(await prisma.individualParticipationRequest.findMany({ where: { eventId: parseId(req.params.eventId) }, orderBy: { createdAt: 'desc' }, include: { college: { select: { name: true } } } })));
}));

// Organizer marks MATCHED (optionally placing the student straight into a team) or CANCELLED.
r.patch('/individual-requests/:id', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { status, teamId } = z.object({ status: z.enum(['MATCHED', 'CANCELLED']), teamId: z.coerce.number().int().positive().optional() }).parse(req.body);
  const row = await prisma.individualParticipationRequest.findUnique({ where: { id } });
  if (!row) throw new HttpError(404, 'Request not found', 'NOT_FOUND');
  if (row.status !== 'PENDING') throw new HttpError(409, `This request is already ${row.status.toLowerCase()}`, 'ALREADY_DECIDED');
  await prisma.$transaction(async (tx) => {
    if (status === 'MATCHED' && teamId) {
      const team = await tx.team.findFirst({ where: { id: teamId, eventId: row.eventId } });
      if (!team) throw new HttpError(404, 'Team not found in this event', 'NOT_FOUND');
      await addMemberToTeam(tx, teamId, { name: row.applicantName, email: row.applicantEmail, phone: row.applicantPhone, studentId: row.studentId, collegeId: row.collegeId, skills: row.skills });
    }
    await tx.individualParticipationRequest.update({ where: { id }, data: { status, matchedTeamId: status === 'MATCHED' ? teamId ?? null : null } });
  });
  res.json(ok({ id, status }));
}));
export default r;
