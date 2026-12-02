// Pure logic tests: no database needed.
import { describe, it, expect, beforeAll } from 'vitest';

let crypto, teams, events;
beforeAll(async () => {
  process.env.DATABASE_URL ||= 'mysql://u:p@localhost:3306/none';
  crypto = await import('../src/utils/crypto.js');
  teams = await import('../src/modules/teams/teams.schemas.js');
  events = await import('../src/modules/events/events.routes.js');
});

const member = (over = {}) => ({ name: 'Asha Rao', email: 'asha@x.com', phone: '+91 98765 43210', collegeName: 'ABC College', studentId: 'S1', skills: 'React', ...over });
const base = (members) => ({ teamName: 'Team A', members, project: { projectTitle: 'Title', problemStatement: 'x'.repeat(25), proposedSolution: 'y'.repeat(25) }, consent: true });

describe('QR token', () => {
  it('is deterministic per team+nonce and unguessable across nonces', () => {
    const a = crypto.makeQrToken(1, 'n1');
    expect(a).toBe(crypto.makeQrToken(1, 'n1'));
    expect(a).not.toBe(crypto.makeQrToken(1, 'n2'));
    expect(a).not.toBe(crypto.makeQrToken(2, 'n1'));
    expect(a.length).toBeGreaterThanOrEqual(40);
  });
  it('contains no team data', () => { expect(crypto.makeQrToken(42, 'n')).not.toMatch(/42/); });
  it('generates unique coupon codes and registration codes', () => {
    const set = new Set(Array.from({ length: 500 }, () => crypto.newCouponCode('FOOD')));
    expect(set.size).toBe(500);
    expect(crypto.newRegistrationCode()).toMatch(/^SH-[A-Z2-9]{6}$/);
  });
});

describe('registration schema', () => {
  it('accepts a valid team with exactly one leader', () => {
    expect(teams.registerSchema.safeParse(base([member({ isLeader: true }), member({ email: 'b@x.com', studentId: 'S2' })])).success).toBe(true);
  });
  it('rejects zero or two leaders', () => {
    expect(teams.registerSchema.safeParse(base([member(), member({ email: 'b@x.com', studentId: 'S2' })])).success).toBe(false);
    expect(teams.registerSchema.safeParse(base([member({ isLeader: true }), member({ email: 'b@x.com', studentId: 'S2', isLeader: true })])).success).toBe(false);
  });
  it('rejects duplicate emails and missing consent', () => {
    expect(teams.registerSchema.safeParse(base([member({ isLeader: true }), member({ studentId: 'S2' })])).success).toBe(false);
    expect(teams.registerSchema.safeParse({ ...base([member({ isLeader: true })]), consent: false }).success).toBe(false);
  });
});

describe('event rules', () => {
  const ok = { hostCollegeId: 1, name: 'Hack', description: 'A long enough description', venue: 'Hall', startDate: '2030-01-02', endDate: '2030-01-03', registrationDeadline: '2030-01-01', minTeamSize: 1, maxTeamSize: 4 };
  it('accepts consistent dates and sizes', () => expect(events.createSchema.safeParse(ok).success).toBe(true));
  it('rejects end before start, late deadline and min > max', () => {
    expect(events.createSchema.safeParse({ ...ok, endDate: '2030-01-01' }).success).toBe(false);
    expect(events.createSchema.safeParse({ ...ok, registrationDeadline: '2030-02-01' }).success).toBe(false);
    expect(events.createSchema.safeParse({ ...ok, minTeamSize: 5 }).success).toBe(false);
  });
  it('registration is open only while status is OPEN and before the deadline', () => {
    expect(events.isRegistrationOpen({ status: 'OPEN', registrationDeadline: new Date(Date.now() + 1e6) })).toBe(true);
    expect(events.isRegistrationOpen({ status: 'OPEN', registrationDeadline: new Date(Date.now() - 1e6) })).toBe(false);
    expect(events.isRegistrationOpen({ status: 'CLOSED', registrationDeadline: new Date(Date.now() + 1e6) })).toBe(false);
  });
});
