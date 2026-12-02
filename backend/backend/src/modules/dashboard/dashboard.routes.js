import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { asyncHandler, ok } from '../../utils/http.js';
import { requireAuth } from '../../middleware/auth.js';

const r = Router();

// Public numbers for the landing page. Only counts, nothing personal.
r.get('/public/stats', asyncHandler(async (_req, res) => {
  const [events, teams, participants, colleges] = await Promise.all([
    prisma.event.count({ where: { status: { not: 'DRAFT' } } }),
    prisma.team.count({ where: { registrationStatus: 'APPROVED' } }),
    prisma.teamMember.count({ where: { team: { registrationStatus: 'APPROVED' } } }),
    prisma.college.count(),
  ]);
  res.json(ok({ events, teams, participants, colleges }));
}));

r.get('/dashboard/organizer', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const eventId = req.query.eventId ? Number(req.query.eventId) : null;
  const t = eventId ? { eventId } : {};
  const ev = eventId ? { id: eventId } : {};
  const ws = eventId ? { room: { eventId } } : {};
  const [totalEvents, openRegistrations, pending, approved, rejected, participants, checkedIn, wsAvail, wsOcc, food, wifi, awaiting] = await Promise.all([
    prisma.event.count({ where: ev }),
    prisma.event.count({ where: { ...ev, status: 'OPEN', registrationDeadline: { gte: new Date() } } }),
    prisma.team.count({ where: { ...t, registrationStatus: 'PENDING' } }),
    prisma.team.count({ where: { ...t, registrationStatus: 'APPROVED' } }),
    prisma.team.count({ where: { ...t, registrationStatus: 'REJECTED' } }),
    prisma.teamMember.count({ where: eventId ? { eventId } : {} }),
    prisma.checkIn.count({ where: { team: t } }),
    prisma.workstation.count({ where: { ...ws, status: 'AVAILABLE' } }),
    prisma.workstation.count({ where: { ...ws, status: 'OCCUPIED' } }),
    prisma.coupon.count({ where: { ...(eventId && { eventId }), type: 'FOOD' } }),
    prisma.coupon.count({ where: { ...(eventId && { eventId }), type: 'WIFI' } }),
    // approved teams whose result is missing, pending, or saved but not yet published
    prisma.team.count({ where: { ...t, registrationStatus: 'APPROVED', OR: [{ result: null }, { result: { isPublished: false } }] } }),
  ]);
  res.json(ok({
    totalEvents, openRegistrations, pendingTeams: pending, approvedTeams: approved, rejectedTeams: rejected,
    totalParticipants: participants, teamsCheckedIn: checkedIn, workstationsAvailable: wsAvail, workstationsOccupied: wsOcc,
    foodCouponsIssued: food, wifiCouponsIssued: wifi, resultsAwaitingPublication: awaiting,
  }));
}));

r.get('/dashboard/volunteer', requireAuth('VOLUNTEER', 'ORGANIZER'), asyncHandler(async (req, res) => {
  const where = req.user.role === 'ORGANIZER' ? { status: { not: 'DRAFT' } } : { staff: { some: { staffUserId: req.user.id } } };
  const events = await prisma.event.findMany({
    where, orderBy: { startDate: 'asc' },
    select: { id: true, name: true, venue: true, startDate: true, endDate: true, status: true, _count: { select: { teams: { where: { registrationStatus: 'APPROVED' } } } } },
  });
  const checked = await prisma.checkIn.groupBy({ by: ['teamId'], where: { team: { eventId: { in: events.map((e) => e.id) } } }, _count: true });
  const byEvent = await prisma.team.findMany({ where: { id: { in: checked.map((c) => c.teamId) } }, select: { eventId: true } });
  const counts = byEvent.reduce((a, t) => ({ ...a, [t.eventId]: (a[t.eventId] || 0) + 1 }), {});
  res.json(ok(events.map((e) => ({ id: e.id, name: e.name, venue: e.venue, startDate: e.startDate, endDate: e.endDate, status: e.status, approvedTeams: e._count.teams, checkedInTeams: counts[e.id] || 0 }))));
}));
export default r;
