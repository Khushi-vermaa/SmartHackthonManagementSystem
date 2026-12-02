import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth } from '../../middleware/auth.js';
import { allocateTeam, reallocateTeam, seatLabel } from '../../services/allocation.service.js';

const r = Router();
const body = z.object({ workstationId: z.coerce.number().int().positive().optional() });

// Allocate to an APPROVED team that has no seat yet (e.g. seats were added after approval).
r.post('/teams/:teamId/allocate', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const teamId = parseId(req.params.teamId);
  const { workstationId } = body.parse(req.body ?? {});
  const alloc = await prisma.$transaction(async (tx) => {
    const team = await tx.team.findUnique({ where: { id: teamId }, include: { allocation: true } });
    if (!team) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
    if (team.registrationStatus !== 'APPROVED') throw new HttpError(409, 'Only approved teams can be allocated a workstation', 'NOT_APPROVED');
    if (team.allocation) throw new HttpError(409, 'Team already has a workstation. Use reallocate to move it.', 'ALREADY_ALLOCATED');
    return allocateTeam(tx, team, req.user.id, workstationId);
  });
  res.status(201).json(ok({ seat: seatLabel(alloc) }));
}));

r.patch('/teams/:teamId/reallocate', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const teamId = parseId(req.params.teamId);
  const { workstationId } = body.parse(req.body ?? {});
  const alloc = await prisma.$transaction(async (tx) => {
    const team = await tx.team.findUnique({ where: { id: teamId } });
    if (!team) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
    return reallocateTeam(tx, team, req.user.id, workstationId);
  });
  res.json(ok({ seat: seatLabel(alloc) }));
}));
export default r;
