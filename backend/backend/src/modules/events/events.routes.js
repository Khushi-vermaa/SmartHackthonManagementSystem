import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth, optionalAuth } from '../../middleware/auth.js';

const r = Router();

const base = z.object({
  hostCollegeId: z.coerce.number().int().positive(),
  name: z.string().trim().min(3).max(150),
  description: z.string().trim().min(10).max(5000),
  venue: z.string().trim().min(2).max(200),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  registrationDeadline: z.coerce.date(),
  minTeamSize: z.coerce.number().int().min(1).max(20),
  maxTeamSize: z.coerce.number().int().min(1).max(20),
});

export const eventRules = (e, ctx) => {
  if (e.endDate < e.startDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must not be before the start date' });
  if (e.registrationDeadline > e.endDate) ctx.addIssue({ code: 'custom', path: ['registrationDeadline'], message: 'Registration deadline must be before the event ends' });
  if (e.minTeamSize > e.maxTeamSize) ctx.addIssue({ code: 'custom', path: ['maxTeamSize'], message: 'Maximum team size must be at least the minimum' });
};
export const createSchema = base.superRefine(eventRules);

export const isRegistrationOpen = (e) => e.status === 'OPEN' && new Date() <= new Date(e.registrationDeadline);
const present = (e) => ({ ...e, registrationOpen: isRegistrationOpen(e) });

// Allowed status changes. Registration can only (re)open while the deadline is still in the future.
const TRANSITIONS = { DRAFT: ['OPEN'], OPEN: ['CLOSED', 'COMPLETED'], CLOSED: ['OPEN', 'COMPLETED'], COMPLETED: [] };

const include = { hostCollege: { select: { id: true, name: true } }, _count: { select: { teams: true } } };

r.get('/events', optionalAuth, asyncHandler(async (req, res) => {
  const { q, status, college, from, to } = req.query;
  const where = {};
  if (req.user?.role !== 'ORGANIZER') where.status = { not: 'DRAFT' }; // drafts are private
  if (status && ['DRAFT', 'OPEN', 'CLOSED', 'COMPLETED'].includes(status)) where.status = req.user?.role === 'ORGANIZER' || status !== 'DRAFT' ? status : 'OPEN';
  if (q) where.name = { contains: String(q) };
  if (college) where.hostCollege = { name: { contains: String(college) } };
  if (from || to) where.startDate = { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) };
  if (req.user?.role === 'VOLUNTEER') where.staff = { some: { staffUserId: req.user.id } }; // volunteers see only their events
  const events = await prisma.event.findMany({ where, include, orderBy: { startDate: 'asc' } });
  res.json(ok(events.map(present)));
}));

r.get('/events/:id', optionalAuth, asyncHandler(async (req, res) => {
  const e = await prisma.event.findUnique({ where: { id: parseId(req.params.id) }, include });
  if (!e || (e.status === 'DRAFT' && req.user?.role !== 'ORGANIZER')) throw new HttpError(404, 'Event not found', 'NOT_FOUND');
  res.json(ok(present(e)));
}));

r.post('/events', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const data = createSchema.parse(req.body);
  const college = await prisma.college.findUnique({ where: { id: data.hostCollegeId } });
  if (!college) throw new HttpError(404, 'Host college not found', 'NOT_FOUND');
  res.status(201).json(ok(present(await prisma.event.create({ data, include }))));
}));

r.patch('/events/:id', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const existing = await prisma.event.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'Event not found', 'NOT_FOUND');
  const patch = base.partial().parse(req.body);
  const merged = createSchema.parse({ ...existing, ...patch }); // validates the combined result
  const teams = await prisma.team.count({ where: { eventId: id } });
  if (teams > 0 && merged.maxTeamSize < existing.maxTeamSize) {
    const over = await prisma.teamMember.groupBy({ by: ['teamId'], where: { eventId: id }, _count: true, having: { teamId: { _count: { gt: merged.maxTeamSize } } } });
    if (over.length) throw new HttpError(409, 'Some registered teams are larger than this new maximum', 'TEAM_SIZE_CONFLICT');
  }
  res.json(ok(present(await prisma.event.update({ where: { id }, data: patch, include }))));
}));

r.patch('/events/:id/status', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { status } = z.object({ status: z.enum(['OPEN', 'CLOSED', 'COMPLETED']) }).parse(req.body);
  const e = await prisma.event.findUnique({ where: { id } });
  if (!e) throw new HttpError(404, 'Event not found', 'NOT_FOUND');
  if (!TRANSITIONS[e.status].includes(status)) throw new HttpError(409, `Cannot change an event from ${e.status} to ${status}`, 'BAD_TRANSITION');
  if (status === 'OPEN' && new Date(e.registrationDeadline) < new Date()) {
    throw new HttpError(409, 'The registration deadline has passed. Extend the deadline before opening registration.', 'DEADLINE_PASSED');
  }
  res.json(ok(present(await prisma.event.update({ where: { id }, data: { status }, include }))));
}));

export default r;
