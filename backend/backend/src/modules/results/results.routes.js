import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth, optionalAuth } from '../../middleware/auth.js';

const r = Router();
const schema = z.object({
  totalScore: z.coerce.number().min(0).max(1000).nullable().optional(),
  judgeRemarks: z.string().trim().max(3000).nullable().optional(),
  adminNotes: z.string().trim().max(3000).nullable().optional(),
  result: z.enum(['PENDING', 'SELECTED', 'NOT_SELECTED']).default('PENDING'),
  showScore: z.boolean().optional(),
});

async function approvedTeam(teamId) {
  const t = await prisma.team.findUnique({ where: { id: teamId } });
  if (!t) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
  if (t.registrationStatus !== 'APPROVED') throw new HttpError(409, 'Results can only be entered for approved teams', 'NOT_APPROVED');
}

r.post('/teams/:teamId/result', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const teamId = parseId(req.params.teamId);
  await approvedTeam(teamId);
  const data = schema.parse(req.body);
  if (await prisma.finalResult.findUnique({ where: { teamId } })) throw new HttpError(409, 'A result already exists. Use PATCH to update it.', 'DUPLICATE');
  res.status(201).json(ok(await prisma.finalResult.create({ data: { teamId, ...data } })));
}));

r.patch('/teams/:teamId/result', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const teamId = parseId(req.params.teamId);
  await approvedTeam(teamId);
  const data = schema.partial().parse(req.body);
  const saved = await prisma.finalResult.upsert({ where: { teamId }, update: data, create: { teamId, ...schema.parse({ result: 'PENDING', ...data }) } });
  // A published result must keep a final decision; if the organizer sets it back to PENDING, hide it again.
  if (saved.isPublished && saved.result === 'PENDING') {
    return res.json(ok(await prisma.finalResult.update({ where: { teamId }, data: { isPublished: false, publishedAt: null, publishedById: null } })));
  }
  res.json(ok(saved));
}));

r.patch('/teams/:teamId/result/publish', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const teamId = parseId(req.params.teamId);
  const { publish } = z.object({ publish: z.boolean().default(true) }).parse(req.body ?? {});
  const existing = await prisma.finalResult.findUnique({ where: { teamId } });
  if (!existing) throw new HttpError(404, 'Save a result before publishing', 'NOT_FOUND');
  if (publish && existing.result === 'PENDING') throw new HttpError(409, 'Choose SELECTED or NOT_SELECTED before publishing', 'RESULT_PENDING');
  res.json(ok(await prisma.finalResult.update({
    where: { teamId },
    data: publish ? { isPublished: true, publishedAt: new Date(), publishedById: req.user.id } : { isPublished: false, publishedAt: null, publishedById: null },
  })));
}));

r.get('/events/:eventId/results', optionalAuth, asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event || event.status === 'DRAFT') throw new HttpError(404, 'Event not found', 'NOT_FOUND');
  const q = req.query.q ? String(req.query.q) : null;
  const search = q && { OR: [{ teamName: { contains: q } }, { registrationCode: { contains: q } }] };

  if (req.user?.role === 'ORGANIZER' && req.query.all === '1') {
    // Organizer view: every approved team with its (possibly unpublished) result and private notes.
    const teams = await prisma.team.findMany({
      where: { eventId, registrationStatus: 'APPROVED', ...search }, orderBy: { teamName: 'asc' },
      select: { id: true, teamName: true, registrationCode: true, project: { select: { projectTitle: true } }, result: { include: { publishedBy: { select: { name: true } } } } },
    });
    return res.json(ok(teams));
  }
  // Public view: published results only, no remarks, no notes, score only when the organizer chose to show it.
  const rows = await prisma.finalResult.findMany({
    where: { isPublished: true, team: { eventId, ...search } }, orderBy: [{ result: 'asc' }, { totalScore: 'desc' }],
    include: { team: { select: { teamName: true, project: { select: { projectTitle: true } } } } },
  });
  res.json(ok(rows.map((x) => ({ teamName: x.team.teamName, projectTitle: x.team.project?.projectTitle, result: x.result, score: x.showScore ? x.totalScore : null, publishedAt: x.publishedAt }))));
}));
export default r;
