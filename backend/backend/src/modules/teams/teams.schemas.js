import { z } from 'zod';

export const memberSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email('Invalid email'),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/, 'Invalid phone number'),
  collegeName: z.string().trim().min(2).max(150),
  studentId: z.string().trim().min(2).max(50),
  skills: z.string().trim().min(2).max(500),
  isLeader: z.boolean().optional(),
});

export const registerSchema = z.object({
  teamName: z.string().trim().min(2).max(80),
  members: z.array(memberSchema).min(1).max(20),
  project: z.object({
    projectTitle: z.string().trim().min(3).max(150),
    problemStatement: z.string().trim().min(20).max(4000),
    proposedSolution: z.string().trim().min(20).max(4000),
  }),
  consent: z.literal(true, { errorMap: () => ({ message: 'You must accept the event rules and privacy notice' }) }),
}).superRefine((d, ctx) => {
  if (d.members.filter((m) => m.isLeader).length !== 1) ctx.addIssue({ code: 'custom', path: ['members'], message: 'Exactly one team leader is required' });
  const emails = new Set(), ids = new Set();
  d.members.forEach((m, i) => {
    const idKey = `${m.collegeName.toLowerCase()}|${m.studentId.toLowerCase()}`;
    if (emails.has(m.email)) ctx.addIssue({ code: 'custom', path: ['members', i, 'email'], message: 'Duplicate email in this team' });
    if (ids.has(idKey)) ctx.addIssue({ code: 'custom', path: ['members', i, 'studentId'], message: 'Duplicate student ID in this team' });
    emails.add(m.email); ids.add(idKey);
  });
});
