import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, ok } from '../../utils/http.js';
import { COOKIE, requireAuth } from '../../middleware/auth.js';
import { loginLimiter } from '../../middleware/rateLimit.js';

const r = Router();
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10); // keeps timing similar for unknown emails
const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

// The JWT travels in an httpOnly cookie, so JavaScript (and any XSS) can never read it.
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000, path: '/' };

r.post('/auth/login', loginLimiter, asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await prisma.staffUser.findUnique({ where: { email } });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.isActive || !valid) throw new HttpError(401, 'Invalid email or password', 'BAD_CREDENTIALS');
  const token = jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
  await prisma.staffUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  res.cookie(COOKIE, token, cookieOptions);
  res.json(ok({ id: user.id, name: user.name, email: user.email, role: user.role }));
}));

r.post('/auth/logout', (_req, res) => {
  res.clearCookie(COOKIE, { ...cookieOptions, maxAge: undefined });
  res.json(ok({ loggedOut: true }));
});

r.get('/auth/me', requireAuth(), (req, res) => res.json(ok(req.user)));

export default r;
