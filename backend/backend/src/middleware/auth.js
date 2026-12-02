import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { HttpError, asyncHandler } from '../utils/http.js';

export const COOKIE = 'smarthack_token';

async function loadUser(req) {
  const header = req.headers.authorization;
  const token = req.cookies?.[COOKIE] || (header?.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    const user = await prisma.staffUser.findUnique({
      where: { id: Number(payload.sub) },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
    return user?.isActive ? user : null; // deactivated accounts lose access immediately
  } catch {
    return null;
  }
}

/** Require a logged-in staff user, optionally limited to some roles. */
export const requireAuth = (...roles) =>
  asyncHandler(async (req, _res, next) => {
    const user = await loadUser(req);
    if (!user) throw new HttpError(401, 'Please log in to continue', 'UNAUTHENTICATED');
    if (roles.length && !roles.includes(user.role)) throw new HttpError(403, 'You do not have permission to do this', 'FORBIDDEN');
    req.user = user;
    next();
  });

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  req.user = await loadUser(req);
  next();
});

/** Organizers may touch any event; volunteers only the events they are assigned to. */
export async function assertEventAccess(user, eventId) {
  if (user.role === 'ORGANIZER') return;
  const row = await prisma.eventStaff.findUnique({ where: { eventId_staffUserId: { eventId, staffUserId: user.id } } });
  if (!row) throw new HttpError(403, 'You are not assigned to this event', 'NOT_ASSIGNED');
}
