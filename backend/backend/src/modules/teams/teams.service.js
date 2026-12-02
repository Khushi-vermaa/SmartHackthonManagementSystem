import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../utils/http.js';
import { newRegistrationCode, safeEqual } from '../../utils/crypto.js';
import { findOrCreateCollege } from '../../services/members.service.js';
import { isRegistrationOpen } from '../events/events.routes.js';

export async function registerTeam(eventId, data, file) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event || event.status === 'DRAFT') throw new HttpError(404, 'Event not found', 'NOT_FOUND');
  if (!isRegistrationOpen(event)) throw new HttpError(409, 'Registration for this event is closed', 'REGISTRATION_CLOSED');
  const n = data.members.length;
  if (n < event.minTeamSize || n > event.maxTeamSize) {
    throw new HttpError(422, `Team size must be between ${event.minTeamSize} and ${event.maxTeamSize} members`, 'TEAM_SIZE');
  }
  const taken = await prisma.teamMember.findFirst({ where: { eventId, email: { in: data.members.map((m) => m.email) } } });
  if (taken) throw new HttpError(409, `${taken.email} is already registered in a team for this event`, 'DUPLICATE_MEMBER');
  if (await prisma.team.findFirst({ where: { eventId, teamName: data.teamName } })) {
    throw new HttpError(409, 'A team with this name already exists in this event', 'DUPLICATE_TEAM');
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const collegeIds = new Map();
      for (const m of data.members) {
        const key = m.collegeName.toLowerCase();
        if (!collegeIds.has(key)) collegeIds.set(key, (await findOrCreateCollege(tx, m.collegeName)).id);
      }
      let code = newRegistrationCode();
      while (await tx.team.findUnique({ where: { registrationCode: code } })) code = newRegistrationCode();

      const team = await tx.team.create({
        data: {
          eventId, teamName: data.teamName, registrationCode: code,
          members: {
            create: data.members.map((m) => ({
              eventId, collegeId: collegeIds.get(m.collegeName.toLowerCase()), name: m.name, email: m.email, phone: m.phone,
              studentId: m.studentId, skills: m.skills, isLeader: !!m.isLeader,
            })),
          },
          project: { create: { ...data.project, pptFilePath: file.filename, originalFileName: file.originalname } },
          notifications: { create: { title: 'Registration received', message: 'Your team is registered and waiting for organizer review.', type: 'REGISTRATION' } },
        },
        include: { members: true },
      });
      const leader = team.members.find((m) => m.isLeader);
      await tx.teamMember.update({ where: { id: leader.id }, data: { leaderKey: team.id } }); // DB-level "one leader" guard
      return team;
    });
  } catch (e) {
    if (e.code === 'P2002') throw new HttpError(409, 'A team member or team name in this registration already exists for the event', 'DUPLICATE');
    throw e;
  }
}

/** Verify "registration code + team leader's email". Same generic error for every failure, so codes cannot be probed. */
export async function verifyLeader(code, email, include = {}) {
  const team = await prisma.team.findUnique({
    where: { registrationCode: String(code || '').trim().toUpperCase() },
    include: { members: { where: { isLeader: true } }, ...include },
  });
  const leader = team?.members?.[0];
  if (!team || !email || !leader || !safeEqual(leader.email, String(email).trim().toLowerCase())) {
    throw new HttpError(404, 'No registration matches that code and leader email', 'NOT_FOUND');
  }
  return team;
}
