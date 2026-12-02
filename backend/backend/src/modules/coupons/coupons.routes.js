import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId, pageParams } from '../../utils/http.js';
import { requireAuth, assertEventAccess } from '../../middleware/auth.js';

const r = Router();
const inc = { teamMember: { select: { name: true, team: { select: { teamName: true, registrationCode: true } } } } };

r.get('/teams/:teamId/coupons', requireAuth(), asyncHandler(async (req, res) => {
  const team = await prisma.team.findUnique({ where: { id: parseId(req.params.teamId) }, select: { eventId: true } });
  if (!team) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
  await assertEventAccess(req.user, team.eventId);
  res.json(ok(await prisma.coupon.findMany({ where: { teamMember: { teamId: parseId(req.params.teamId) } }, include: inc, orderBy: [{ teamMemberId: 'asc' }, { type: 'asc' }] })));
}));

r.get('/events/:eventId/coupons', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const { page, pageSize, skip, take } = pageParams({ pageSize: 20, ...req.query });
  const { type, status, q } = req.query;
  const where = {
    eventId, ...(['FOOD', 'WIFI'].includes(type) && { type }), ...(['ISSUED', 'REDEEMED', 'CANCELLED'].includes(status) && { status }),
    ...(q && { OR: [{ code: { contains: String(q) } }, { teamMember: { name: { contains: String(q) } } }, { teamMember: { team: { teamName: { contains: String(q) } } } }] }),
  };
  const [total, rows, grouped] = await Promise.all([
    prisma.coupon.count({ where }),
    prisma.coupon.findMany({ where, skip, take, include: inc, orderBy: { id: 'desc' } }),
    prisma.coupon.groupBy({ by: ['type', 'status'], where: { eventId }, _count: true }),
  ]);
  const stats = { FOOD: { ISSUED: 0, REDEEMED: 0, CANCELLED: 0 }, WIFI: { ISSUED: 0, REDEEMED: 0, CANCELLED: 0 } };
  grouped.forEach((g) => { stats[g.type][g.status] = g._count; });
  res.json(ok(rows, { page, pageSize, total, totalPages: Math.ceil(total / pageSize), stats }));
}));

// Redeem exactly once: the UPDATE only matches while the coupon is still ISSUED.
r.patch('/coupons/:id/redeem', requireAuth(), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const coupon = await prisma.coupon.findUnique({ where: { id } });
  if (!coupon) throw new HttpError(404, 'Coupon not found', 'NOT_FOUND');
  await assertEventAccess(req.user, coupon.eventId);
  const done = await prisma.coupon.updateMany({ where: { id, status: 'ISSUED' }, data: { status: 'REDEEMED', redeemedAt: new Date(), redeemedById: req.user.id } });
  if (!done.count) throw new HttpError(409, `This coupon is already ${coupon.status.toLowerCase()}`, 'NOT_REDEEMABLE');
  res.json(ok(await prisma.coupon.findUnique({ where: { id } })));
}));
export default r;
