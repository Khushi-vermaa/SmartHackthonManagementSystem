import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok, parseId } from '../../utils/http.js';
import { requireAuth, optionalAuth } from '../../middleware/auth.js';
import { upload, verifyPptSignature, removeFile } from '../../middleware/upload.js';
import { uploadPath } from '../../config/env.js';
import { verifyLeader } from '../teams/teams.service.js';
import { publicWriteLimiter } from '../../middleware/rateLimit.js';

const r = Router();
const textSchema = z.object({
  projectTitle: z.string().trim().min(3).max(150),
  problemStatement: z.string().trim().min(20).max(4000),
  proposedSolution: z.string().trim().min(20).max(4000),
});

r.get('/teams/:teamId/project', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const p = await prisma.projectSubmission.findUnique({ where: { teamId: parseId(req.params.teamId) } });
  if (!p) throw new HttpError(404, 'No project submitted', 'NOT_FOUND');
  const { pptFilePath, ...safe } = p; // internal storage name is not exposed
  res.json(ok(safe));
}));

// Replace the project. Allowed for organizers, or for the team leader (registrationCode + email in the form).
r.post('/teams/:teamId/project', publicWriteLimiter, optionalAuth, upload.single('ppt'), asyncHandler(async (req, res) => {
  const file = req.file;
  try {
    const teamId = parseId(req.params.teamId);
    if (req.user?.role !== 'ORGANIZER') {
      const team = await verifyLeader(req.body.registrationCode, req.body.email);
      if (team.id !== teamId) throw new HttpError(404, 'No registration matches that code and leader email', 'NOT_FOUND');
    }
    const team = await prisma.team.findUnique({ where: { id: teamId }, include: { event: true, project: true } });
    if (!team) throw new HttpError(404, 'Team not found', 'NOT_FOUND');
    if (req.user?.role !== 'ORGANIZER' && team.event.status !== 'OPEN') throw new HttpError(409, 'Registration is closed; the project can no longer be changed', 'REGISTRATION_CLOSED');
    const text = textSchema.parse(req.body);
    if (file) verifyPptSignature(file);
    else if (!team.project) throw new HttpError(400, 'Please attach your presentation', 'FILE_REQUIRED');
    const data = { ...text, ...(file && { pptFilePath: file.filename, originalFileName: file.originalname }) };
    const saved = await prisma.projectSubmission.upsert({ where: { teamId }, update: data, create: { teamId, ...data } });
    if (file && team.project) removeFile(team.project.pptFilePath);
    res.json(ok({ projectTitle: saved.projectTitle, originalFileName: saved.originalFileName }));
  } catch (e) {
    removeFile(file?.filename);
    throw e;
  }
}));

// Protected download: organizers only, path is rebuilt from a stored random name (no traversal possible).
r.get('/teams/:teamId/project/download', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const p = await prisma.projectSubmission.findUnique({ where: { teamId: parseId(req.params.teamId) } });
  if (!p) throw new HttpError(404, 'No project submitted', 'NOT_FOUND');
  const full = path.join(uploadPath, path.basename(p.pptFilePath));
  if (!fs.existsSync(full)) throw new HttpError(404, 'The uploaded file is missing from storage', 'FILE_MISSING');
  res.download(full, p.originalFileName);
}));
export default r;
