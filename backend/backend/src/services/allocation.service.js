import { HttpError } from '../utils/http.js';

export const allocInclude = { workstation: { include: { room: true } } };

/**
 * Atomically claim a workstation. The UPDATE ... WHERE status='AVAILABLE' succeeds for exactly one caller,
 * so two simultaneous approvals can never take the same seat.
 */
export async function claimWorkstation(tx, eventId, preferredId) {
  if (preferredId) {
    const ws = await tx.workstation.findFirst({ where: { id: preferredId, room: { eventId } } });
    if (!ws) throw new HttpError(404, 'Workstation not found for this event', 'NOT_FOUND');
    const r = await tx.workstation.updateMany({ where: { id: preferredId, status: 'AVAILABLE' }, data: { status: 'OCCUPIED' } });
    if (r.count !== 1) throw new HttpError(409, 'That workstation is not available', 'WORKSTATION_UNAVAILABLE');
    return preferredId;
  }
  const candidates = await tx.workstation.findMany({
    where: { status: 'AVAILABLE', room: { eventId } },
    orderBy: [{ roomId: 'asc' }, { workstationNumber: 'asc' }],
    take: 10, select: { id: true },
  });
  for (const c of candidates) {
    const r = await tx.workstation.updateMany({ where: { id: c.id, status: 'AVAILABLE' }, data: { status: 'OCCUPIED' } });
    if (r.count === 1) return c.id;
  }
  throw new HttpError(409, 'No workstation is available. Add or free a workstation, then try again.', 'NO_WORKSTATION');
}

export async function allocateTeam(tx, team, staffId, workstationId) {
  const wsId = await claimWorkstation(tx, team.eventId, workstationId);
  return tx.roomAllocation.create({ data: { teamId: team.id, workstationId: wsId, allocatedById: staffId }, include: allocInclude });
}

export async function reallocateTeam(tx, team, staffId, workstationId) {
  const current = await tx.roomAllocation.findUnique({ where: { teamId: team.id } });
  if (!current) throw new HttpError(409, 'Team has no allocation yet. Allocate a workstation first.', 'NO_ALLOCATION');
  if (workstationId && current.workstationId === workstationId) throw new HttpError(400, 'Team already uses this workstation', 'SAME_WORKSTATION');
  const newId = await claimWorkstation(tx, team.eventId, workstationId);
  const updated = await tx.roomAllocation.update({
    where: { teamId: team.id }, data: { workstationId: newId, allocatedById: staffId }, include: allocInclude,
  });
  await tx.workstation.update({ where: { id: current.workstationId }, data: { status: 'AVAILABLE' } });
  return updated;
}

export async function releaseAllocation(tx, teamId) {
  const a = await tx.roomAllocation.findUnique({ where: { teamId } });
  if (!a) return;
  await tx.roomAllocation.delete({ where: { teamId } });
  await tx.workstation.update({ where: { id: a.workstationId }, data: { status: 'AVAILABLE' } });
}

export const seatLabel = (alloc) => (alloc ? `Room ${alloc.workstation.room.roomNumber} / Seat ${alloc.workstation.workstationNumber}` : null);
