import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth, assertEventAccess } from '../../middleware/auth.js';

const r = Router();
const wsInclude = { orderBy: { workstationNumber: 'asc' }, include: { allocation: { include: { team: { select: { id: true, teamName: true, registrationCode: true } } } } } };

r.get('/events/:eventId/rooms', requireAuth(), asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  await assertEventAccess(req.user, eventId);
  res.json(ok(await prisma.room.findMany({ where: { eventId }, orderBy: { roomNumber: 'asc' }, include: { workstations: wsInclude } })));
}));

r.post('/events/:eventId/rooms', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const d = z.object({
    roomNumber: z.string().trim().min(1).max(30), location: z.string().trim().max(150).optional().nullable(),
    workstationCount: z.coerce.number().int().min(0).max(200).optional().default(0),
  }).parse(req.body);
  if (!(await prisma.event.findUnique({ where: { id: eventId } }))) throw new HttpError(404, 'Event not found', 'NOT_FOUND');
  try {
    const room = await prisma.room.create({
      data: {
        eventId, roomNumber: d.roomNumber, location: d.location || null,
        workstations: { create: Array.from({ length: d.workstationCount }, (_, i) => ({ workstationNumber: i + 1 })) },
      },
      include: { workstations: wsInclude },
    });
    res.status(201).json(ok(room));
  } catch (e) {
    if (e.code === 'P2002') throw new HttpError(409, 'A room with this number already exists in the event', 'DUPLICATE');
    throw e;
  }
}));

r.patch('/rooms/:id', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const d = z.object({ roomNumber: z.string().trim().min(1).max(30).optional(), location: z.string().trim().max(150).nullable().optional() }).parse(req.body);
  try { res.json(ok(await prisma.room.update({ where: { id: parseId(req.params.id) }, data: d }))); }
  catch (e) { if (e.code === 'P2002') throw new HttpError(409, 'A room with this number already exists', 'DUPLICATE'); throw e; }
}));

r.post('/rooms/:roomId/workstations', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const roomId = parseId(req.params.roomId);
  const { count } = z.object({ count: z.coerce.number().int().min(1).max(100).default(1) }).parse(req.body ?? {});
  const created = await prisma.$transaction(async (tx) => {
    if (!(await tx.room.findUnique({ where: { id: roomId } }))) throw new HttpError(404, 'Room not found', 'NOT_FOUND');
    const max = await tx.workstation.aggregate({ where: { roomId }, _max: { workstationNumber: true } });
    const start = (max._max.workstationNumber ?? 0) + 1;
    await tx.workstation.createMany({ data: Array.from({ length: count }, (_, i) => ({ roomId, workstationNumber: start + i })) });
    return tx.workstation.findMany({ where: { roomId, workstationNumber: { gte: start } }, orderBy: { workstationNumber: 'asc' } });
  });
  res.status(201).json(ok(created));
}));

// Only AVAILABLE <-> INACTIVE can be set by hand. OCCUPIED is controlled solely by allocations.
r.patch('/workstations/:id', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { status } = z.object({ status: z.enum(['AVAILABLE', 'INACTIVE']) }).parse(req.body);
  const result = await prisma.workstation.updateMany({ where: { id, status: { not: 'OCCUPIED' } }, data: { status } });
  if (!result.count) {
    const ws = await prisma.workstation.findUnique({ where: { id } });
    if (!ws) throw new HttpError(404, 'Workstation not found', 'NOT_FOUND');
    throw new HttpError(409, 'This workstation is occupied. Reassign its team first.', 'OCCUPIED');
  }
  res.json(ok(await prisma.workstation.findUnique({ where: { id } })));
}));

r.get('/events/:eventId/workstations', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const list = await prisma.workstation.findMany({
    where: { room: { eventId } }, orderBy: [{ roomId: 'asc' }, { workstationNumber: 'asc' }],
    include: { room: { select: { roomNumber: true } }, allocation: { include: { team: { select: { teamName: true } } } } },
  });
  const summary = list.reduce((a, w) => ({ ...a, [w.status]: (a[w.status] || 0) + 1 }), { AVAILABLE: 0, OCCUPIED: 0, INACTIVE: 0 });
  res.json(ok(list, { summary }));
}));
export default r;
