import rateLimit from 'express-rate-limit';

const make = (windowMs, max, message) =>
  rateLimit({
    windowMs, max, standardHeaders: true, legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    message: { success: false, message, code: 'RATE_LIMITED' },
  });

export const loginLimiter = make(15 * 60 * 1000, 10, 'Too many login attempts. Try again in a few minutes.');
export const lookupLimiter = make(15 * 60 * 1000, 40, 'Too many lookups. Try again in a few minutes.');
export const publicWriteLimiter = make(60 * 60 * 1000, 60, 'Too many submissions from this network. Try again later.');
