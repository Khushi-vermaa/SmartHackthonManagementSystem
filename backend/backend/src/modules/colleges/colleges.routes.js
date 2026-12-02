import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth } from '../../middleware/auth.js';

const r = Router();
const schema = z.object({
  name: z.string().trim().min(2).max(150),
  code: z.string().trim().min(2).max(20).toUpperCase(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  website: z.string().trim().url().optional().nullable().or(z.literal('')),
});

r.get('/colleges', asyncHandler(async (_req, res) => {
  res.json(ok(await prisma.college.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, code: true, city: true, state: true, website: true } })));
}));
r.get('/colleges/:id', asyncHandler(async (req, res) => {
  const c = await prisma.college.findUnique({ where: { id: parseId(req.params.id) } });
  if (!c) throw new HttpError(404, 'College not found', 'NOT_FOUND');
  res.json(ok(c));
}));
r.post('/colleges', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const data = schema.parse(req.body);
  res.status(201).json(ok(await prisma.college.create({ data: { ...data, website: data.website || null } })));
}));
r.patch('/colleges/:id', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const data = schema.partial().parse(req.body);
  res.json(ok(await prisma.college.update({ where: { id: parseId(req.params.id) }, data })));
}));
export default r;
