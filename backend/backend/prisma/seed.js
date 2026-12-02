// Development seed. Wipes ALL data and rebuilds a demo hackathon. Refuses to run in production.
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { env, uploadPath } from '../src/config/env.js';
import { makeQrToken, newNonce, sha256, newRegistrationCode, newCouponCode } from '../src/utils/crypto.js';

if (env.NODE_ENV === 'production') { console.error('Refusing to seed a production database.'); process.exit(1); }
const prisma = new PrismaClient();
const day = 86400000;
const now = Date.now();

const ORG_EMAIL = process.env.SEED_ORGANIZER_EMAIL || 'organizer@smarthack.dev';
const ORG_PASS = process.env.SEED_ORGANIZER_PASSWORD || 'Organizer@123';
const VOL_PASS = process.env.SEED_VOLUNTEER_PASSWORD || 'Volunteer@123';

async function wipe() {
  for (const m of ['scanLog', 'notification', 'coupon', 'checkIn', 'finalResult', 'qrPass', 'roomAllocation', 'teamJoinRequest',
    'individualParticipationRequest', 'projectSubmission', 'teamMember', 'team', 'workstation', 'room', 'eventStaff', 'event', 'staffUser', 'college']) {
    await prisma[m].deleteMany();
  }
}

async function main() {
  await wipe();
  fs.mkdirSync(uploadPath, { recursive: true });
  // Placeholder only: lets the "download PPT" button respond in demos. It is not a real presentation.
  fs.writeFileSync(path.join(uploadPath, 'seed-sample.pptx'), Buffer.concat([Buffer.from('PK'), Buffer.alloc(64)]));

  const [host, green, river, lake] = await Promise.all([
    prisma.college.create({ data: { name: 'SmartHack Institute of Technology', code: 'SIT', city: 'Delhi', state: 'Delhi' } }),
    prisma.college.create({ data: { name: 'Greenfield Engineering College', code: 'GEC', city: 'Pune', state: 'Maharashtra' } }),
    prisma.college.create({ data: { name: 'Riverdale University', code: 'RDU', city: 'Jaipur', state: 'Rajasthan' } }),
    prisma.college.create({ data: { name: 'Lakeview Institute of Science', code: 'LIS', city: 'Bhopal', state: 'Madhya Pradesh' } }),
  ]);

  const event = await prisma.event.create({
    data: {
      hostCollegeId: host.id, name: 'SmartHack Demo Hackathon 2026', venue: 'Innovation Block, SIT Campus',
      description: 'A 24-hour inter-college hackathon. Build something useful for campus life, present it on paper to the judges, and win.',
      startDate: new Date(now + 14 * day), endDate: new Date(now + 15 * day), registrationDeadline: new Date(now + 10 * day),
      minTeamSize: 2, maxTeamSize: 4, status: 'OPEN',
    },
  });

  const organizer = await prisma.staffUser.create({ data: { name: 'Olivia Organizer', email: ORG_EMAIL, role: 'ORGANIZER', passwordHash: await bcrypt.hash(ORG_PASS, 10) } });
  const volunteers = [];
  for (const [i, name] of ['Vikram Volunteer', 'Vaani Volunteer'].entries()) {
    const v = await prisma.staffUser.create({ data: { name, email: `volunteer${i + 1}@smarthack.dev`, role: 'VOLUNTEER', passwordHash: await bcrypt.hash(VOL_PASS, 10) } });
    await prisma.eventStaff.create({ data: { eventId: event.id, staffUserId: v.id } });
    volunteers.push(v);
  }

  const mkRoom = (roomNumber, location, n) => prisma.room.create({
    data: { eventId: event.id, roomNumber, location, workstations: { create: Array.from({ length: n }, (_, i) => ({ workstationNumber: i + 1 })) } },
    include: { workstations: { orderBy: { workstationNumber: 'asc' } } },
  });
  const [r1, r2] = [await mkRoom('R101', 'Ground floor', 8), await mkRoom('R102', 'First floor', 6)];
  const seats = [...r1.workstations, ...r2.workstations];
  let seatIdx = 0;

  const project = (title) => ({
    projectTitle: title, pptFilePath: 'seed-sample.pptx', originalFileName: `${title.replace(/\W+/g, '-')}.pptx`,
    problemStatement: 'Students waste a lot of time on manual, paper-based campus processes that could be automated.',
    proposedSolution: 'A lightweight web app with a simple interface, automated notifications and a clear dashboard for staff.',
  });
  const person = (name, college, i, extra = {}) => ({ name, collegeId: college.id, email: `${name.split(' ')[0].toLowerCase()}${i}@example.com`, phone: `+91 98765 4${String(i).padStart(4, '0')}`, studentId: `${college.code}${2000 + i}`, skills: 'React, Node.js, UI design', ...extra });

  let n = 0;
  async function makeTeam({ name, status, members, title, looking = false, note }) {
    const team = await prisma.team.create({
      data: {
        eventId: event.id, teamName: name, registrationCode: newRegistrationCode(), registrationStatus: status, lookingForMembers: looking,
        reviewedById: status === 'PENDING' ? null : organizer.id, reviewedAt: status === 'PENDING' ? null : new Date(), reviewNote: note ?? null,
        project: { create: project(title) },
        members: { create: members.map((m, i) => ({ ...m, eventId: event.id, isLeader: i === 0 })) },
      },
      include: { members: true },
    });
    await prisma.teamMember.update({ where: { id: team.members[0].id }, data: { leaderKey: team.id } });
    if (status === 'APPROVED') {
      const seat = seats[seatIdx++];
      await prisma.workstation.update({ where: { id: seat.id }, data: { status: 'OCCUPIED' } });
      await prisma.roomAllocation.create({ data: { teamId: team.id, workstationId: seat.id, allocatedById: organizer.id } });
      const nonce = newNonce(); const token = makeQrToken(team.id, nonce);
      await prisma.qrPass.create({ data: { teamId: team.id, nonce, tokenHash: sha256(token) } });
      console.log(`  QR token for "${name}" (${team.registrationCode}): ${token}`);
    }
    return team;
  }
  const mk = (names, colleges) => names.map((nm, i) => person(nm, colleges[i % colleges.length], ++n));

  console.log('Seeded teams:');
  await makeTeam({ name: 'Byte Bandits', status: 'PENDING', title: 'Campus Canteen Queue Predictor', members: mk(['Aarav Sharma', 'Meera Nair', 'Kabir Singh'], [host, green, river]) });
  const nullPointers = await makeTeam({ name: 'Null Pointers', status: 'PENDING', looking: true, title: 'Lost & Found Matcher', members: mk(['Diya Patel', 'Rohan Gupta'], [lake, host]) });
  await makeTeam({ name: 'Code Cartel', status: 'APPROVED', title: 'Smart Timetable Planner', members: mk(['Ishaan Verma', 'Anaya Iyer', 'Zoya Khan'], [river, river, green]) });
  const pixel = await makeTeam({ name: 'Pixel Pioneers', status: 'APPROVED', title: 'AR Campus Guide', members: mk(['Neha Reddy', 'Arjun Das'], [green, lake]) });
  const syntax = await makeTeam({ name: 'Syntax Squad', status: 'APPROVED', title: 'Study Group Finder', members: mk(['Tara Menon', 'Yash Kulkarni', 'Sara Ali'], [host, host, lake]) });
  await makeTeam({ name: 'Stack Smashers', status: 'REJECTED', note: 'Incomplete project description. Please resubmit with details.', title: 'Untitled', members: mk(['Dev Malhotra', 'Pooja Rao'], [river, green]) });

  // One checked-in team with FOOD + WIFI coupons for every member.
  await prisma.checkIn.create({ data: { teamId: pixel.id, volunteerId: volunteers[0].id } });
  for (const m of pixel.members) {
    for (const type of ['FOOD', 'WIFI']) await prisma.coupon.create({ data: { eventId: event.id, teamMemberId: m.id, type, code: newCouponCode(type) } });
  }
  // One published and one unpublished result.
  await prisma.finalResult.create({ data: { teamId: pixel.id, totalScore: 87.5, result: 'SELECTED', judgeRemarks: 'Great demo and clear impact.', adminNotes: 'Shortlist for finale', isPublished: true, publishedAt: new Date(), publishedById: organizer.id } });
  await prisma.finalResult.create({ data: { teamId: syntax.id, totalScore: 61, result: 'NOT_SELECTED', judgeRemarks: 'Good idea, needs more depth.', isPublished: false } });

  // Teammate-finding samples.
  const stud = person('Kiran Joshi', lake, ++n, { skills: 'Python, ML, data viz' });
  await prisma.individualParticipationRequest.create({ data: { eventId: event.id, applicantName: stud.name, applicantEmail: stud.email, studentId: stud.studentId, collegeId: lake.id, skills: stud.skills, preferredRole: 'Data / ML' } });
  const joiner = person('Mira Bhatt', green, ++n, { skills: 'Figma, CSS' });
  await prisma.teamJoinRequest.create({ data: { eventId: event.id, teamId: nullPointers.id, applicantName: joiner.name, applicantEmail: joiner.email, studentId: joiner.studentId, collegeId: green.id, skills: joiner.skills, preferredRole: 'UI designer', message: 'Happy to help with the design.' } });

  console.log(`\nDemo accounts (development only):\n  Organizer  ${ORG_EMAIL} / ${ORG_PASS}\n  Volunteer  volunteer1@smarthack.dev / ${VOL_PASS}\n  Volunteer  volunteer2@smarthack.dev / ${VOL_PASS}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
