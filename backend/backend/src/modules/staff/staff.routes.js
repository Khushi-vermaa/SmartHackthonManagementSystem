import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth } from '../../middleware/auth.js';

const r = Router();
const organizerOnly = requireAuth('ORGANIZER'); // per-route, NOT r.use(): a router-level guard would block every public route mounted after this router

const select = {
  id: true, name: true, email: true, role: true, isActive: true, lastLoginAt: true, createdAt: true,
  eventStaff: { select: { eventId: true, assignedAt: true, event: { select: { id: true, name: true } } } },
};
const password = z.string().min(8, 'Password must be at least 8 characters').max(100);

r.get('/staff', organizerOnly, asyncHandler(async (_req, res) => {
  res.json(ok(await prisma.staffUser.findMany({ where: { role: 'VOLUNTEER' }, select, orderBy: { name: 'asc' } })));
}));

// Volunteers are only ever created here. There is no public sign-up route.
r.post('/staff', organizerOnly, asyncHandler(async (req, res) => {
  const d = z.object({
    name: z.string().trim().min(2).max(100), email: z.string().trim().toLowerCase().email(), password,
    eventIds: z.array(z.coerce.number().int().positive()).optional().default([]),
  }).parse(req.body);
  const user = await prisma.staffUser.create({
    data: {
      name: d.name, email: d.email, role: 'VOLUNTEER', passwordHash: await bcrypt.hash(d.password, 10),
      eventStaff: { create: d.eventIds.map((eventId) => ({ eventId })) },
    }, select,
  });
  res.status(201).json(ok(user));
}));

r.patch('/staff/:id', organizerOnly, asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const d = z.object({ name: z.string().trim().min(2).max(100).optional(), isActive: z.boolean().optional(), password: password.optional() }).parse(req.body);
  const target = await prisma.staffUser.findUnique({ where: { id } });
  if (!target || target.role !== 'VOLUNTEER') throw new HttpError(404, 'Volunteer not found', 'NOT_FOUND');
  const data = { name: d.name, isActive: d.isActive };
  if (d.password) data.passwordHash = await bcrypt.hash(d.password, 10); // organizer sets a temporary password
  res.json(ok(await prisma.staffUser.update({ where: { id }, data, select })));
}));

r.post('/events/:eventId/staff', organizerOnly, asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const { staffUserId } = z.object({ staffUserId: z.coerce.number().int().positive() }).parse(req.body);
  const [event, user] = await Promise.all([prisma.event.findUnique({ where: { id: eventId } }), prisma.staffUser.findUnique({ where: { id: staffUserId } })]);
  if (!event || !user || user.role !== 'VOLUNTEER') throw new HttpError(404, 'Event or volunteer not found', 'NOT_FOUND');
  try {
    res.status(201).json(ok(await prisma.eventStaff.create({ data: { eventId, staffUserId } })));
  } catch (e) {
    if (e.code === 'P2002') throw new HttpError(409, 'Volunteer is already assigned to this event', 'DUPLICATE');
    throw e;
  }
}));

r.delete('/events/:eventId/staff/:staffUserId', organizerOnly, asyncHandler(async (req, res) => {
  const r2 = await prisma.eventStaff.deleteMany({ where: { eventId: parseId(req.params.eventId), staffUserId: parseId(req.params.staffUserId) } });
  if (!r2.count) throw new HttpError(404, 'Assignment not found', 'NOT_FOUND');
  res.json(ok({ removed: true }));
}));
export default r;
