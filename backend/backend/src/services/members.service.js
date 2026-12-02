import { HttpError } from '../utils/http.js';
import { newCouponCode } from '../utils/crypto.js';

export async function findOrCreateCollege(db, name) {
  const clean = name.trim().replace(/\s+/g, ' ');
  const found = await db.college.findFirst({ where: { name: clean } }); // MySQL collation => case-insensitive
  if (found) return found;
  const base = clean.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 8) || 'COL';
  return db.college.create({ data: { name: clean, code: `${base}-${Math.random().toString(36).slice(2, 6).toUpperCase()}` } });
}

/**
 * Add one person to an existing team (join request accepted / individual matched).
 * Re-checks size limits and duplicates inside the transaction; locks the team row so two
 * simultaneous accepts cannot overshoot the maximum team size.
 */
export async function addMemberToTeam(tx, teamId, applicant) {
  await tx.$queryRaw`SELECT id FROM Team WHERE id = ${teamId} FOR UPDATE`;
  const team = await tx.team.findUnique({ where: { id: teamId }, include: { event: true, checkIn: true } });
  if (!team) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
  if (team.registrationStatus === 'REJECTED') throw new HttpError(409, 'This team was rejected and cannot take new members', 'TEAM_REJECTED');
  const count = await tx.teamMember.count({ where: { teamId } });
  if (count >= team.event.maxTeamSize) throw new HttpError(409, `Team is full (maximum ${team.event.maxTeamSize} members)`, 'TEAM_FULL');
  const dup = await tx.teamMember.findFirst({
    where: { eventId: team.eventId, OR: [{ email: applicant.email }, { collegeId: applicant.collegeId, studentId: applicant.studentId }] },
  });
  if (dup) throw new HttpError(409, 'This student is already a member of a team in this event', 'DUPLICATE_MEMBER');
  const member = await tx.teamMember.create({
    data: {
      teamId, eventId: team.eventId, collegeId: applicant.collegeId, name: applicant.name, email: applicant.email,
      phone: applicant.phone || '-', studentId: applicant.studentId, skills: applicant.skills, isLeader: false,
    },
  });
  // If the team has already been checked in, the newcomer gets their coupons straight away.
  if (team.checkIn) {
    await tx.coupon.createMany({
      data: ['FOOD', 'WIFI'].map((type) => ({ eventId: team.eventId, teamMemberId: member.id, type, code: newCouponCode(type) })),
      skipDuplicates: true,
    });
  }
  return member;
}
