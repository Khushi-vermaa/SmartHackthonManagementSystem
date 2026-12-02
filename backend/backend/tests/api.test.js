// End-to-end API tests. They need a MySQL test database that has been migrated and seeded:
//   (use a separate DATABASE_URL!)  npx prisma migrate deploy && npm run seed && npm test
import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';

let app;
const PPTX = Buffer.concat([Buffer.from('PK'), Buffer.alloc(64)]);
const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const ORG = { email: process.env.SEED_ORGANIZER_EMAIL || 'organizer@smarthack.dev', password: process.env.SEED_ORGANIZER_PASSWORD || 'Organizer@123' };
const VOL = { email: 'volunteer1@smarthack.dev', password: process.env.SEED_VOLUNTEER_PASSWORD || 'Volunteer@123' };
const suffix = Date.now().toString(36);

let org, vol, eventId, teamId, code, leaderEmail, token;
const login = async (creds) => { const a = request.agent(app); const r = await a.post('/api/auth/login').send(creds); expect(r.status).toBe(200); return a; };
const member = (i, leader) => ({ name: `Tester ${i}`, email: `t${i}.${suffix}@example.com`, phone: '+91 98765 43210', collegeName: i % 2 ? 'Test College A' : 'Test College B', studentId: `ID${i}${suffix}`, skills: 'JS', isLeader: leader });

beforeAll(async () => {
  app = (await import('../src/app.js')).default;
  org = await login(ORG); vol = await login(VOL);
  eventId = (await org.get('/api/events')).body.data.find((e) => e.status === 'OPEN').id;
});

describe('authentication and permissions', () => {
  it('rejects bad credentials', async () => { expect((await request(app).post('/api/auth/login').send({ email: ORG.email, password: 'wrong-password' })).status).toBe(401); });
  it('blocks anonymous access to admin APIs', async () => {
    expect((await request(app).get('/api/dashboard/organizer')).status).toBe(401);
    expect((await request(app).get('/api/staff')).status).toBe(401);
  });
  it('blocks volunteers from organizer operations', async () => {
    expect((await vol.get('/api/dashboard/organizer')).status).toBe(403);
    expect((await vol.patch('/api/teams/1/approve').send({})).status).toBe(403);
    expect((await vol.post('/api/events').send({})).status).toBe(403);
  });
});

describe('registration', () => {
  it('rejects a registration without a PPT or with a wrong file type', async () => {
    const data = JSON.stringify({});
    expect((await request(app).post(`/api/events/${eventId}/teams`).field('data', data)).status).toBe(400);
    expect((await request(app).post(`/api/events/${eventId}/teams`).field('data', data).attach('ppt', Buffer.from('hi'), { filename: 'x.exe', contentType: 'application/octet-stream' })).status).toBe(400);
  });
  it('registers a team, which starts as PENDING', async () => {
    const members = [member(1, true), member(2), member(3)];
    leaderEmail = members[0].email;
    const body = { teamName: `Test Team ${suffix}`, members, consent: true, project: { projectTitle: 'Test Project', problemStatement: 'A problem statement that is long enough.', proposedSolution: 'A proposed solution that is long enough.' } };
    const r = await request(app).post(`/api/events/${eventId}/teams`).field('data', JSON.stringify(body)).attach('ppt', PPTX, { filename: 'deck.pptx', contentType: MIME });
    expect(r.status).toBe(201);
    expect(r.body.data.status).toBe('PENDING');
    code = r.body.data.registrationCode;
    const dup = await request(app).post(`/api/events/${eventId}/teams`).field('data', JSON.stringify(body)).attach('ppt', PPTX, { filename: 'deck.pptx', contentType: MIME });
    expect(dup.status).toBe(409);
  });
  it('requires the leader email to look up a status', async () => {
    expect((await request(app).get(`/api/teams/registration-status/${code}`)).status).toBe(404);
    expect((await request(app).get(`/api/teams/registration-status/${code}?email=nobody@x.com`)).status).toBe(404);
    const r = await request(app).get(`/api/teams/registration-status/${code}?email=${leaderEmail}`);
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('PENDING');
    expect(r.body.data.qr).toBeNull();
  });
});

describe('approval, QR check-in and coupons', () => {
  it('approves the team, allocating a seat and issuing a QR token', async () => {
    teamId = (await org.get(`/api/teams?q=${code}`)).body.data[0].id;
    const r = await org.patch(`/api/teams/${teamId}/approve`).send({});
    expect(r.status).toBe(200);
    expect(r.body.data.seat).toMatch(/Room/);
    token = r.body.data.token;
    expect((await org.patch(`/api/teams/${teamId}/approve`).send({})).status).toBe(409);
  });
  it('rejects an unknown token and logs it', async () => {
    const r = await vol.post('/api/check-in/scan').send({ token: 'definitely-not-a-valid-token-123' });
    expect(r.status).toBe(404);
    expect(r.body.code).toBe('INVALID_PASS');
  });
  it('checks the team in once and issues one FOOD and one WIFI coupon per member', async () => {
    const first = await vol.post('/api/check-in/scan').send({ token, eventId });
    expect(first.status).toBe(201);
    expect(first.body.data.alreadyCheckedIn).toBe(false);
    expect(first.body.data.members).toHaveLength(3);
    first.body.data.members.forEach((m) => expect(m.coupons.map((c) => c.type).sort()).toEqual(['FOOD', 'WIFI']));
    const again = await vol.post('/api/check-in/scan').send({ token, eventId });
    expect(again.status).toBe(200);
    expect(again.body.data.alreadyCheckedIn).toBe(true);
    const coupons = await org.get(`/api/teams/${teamId}/coupons`);
    expect(coupons.body.data).toHaveLength(6);
  });
  it('handles simultaneous scans without duplicates', async () => {
    const c = (await org.get('/api/teams?q=Syntax')).body.data[0];
    const t = (await org.post(`/api/teams/${c.id}/qr-pass`).send({ action: 'regenerate' })).body.data.token;
    await Promise.all([vol.post('/api/check-in/scan').send({ token: t }), vol.post('/api/check-in/scan').send({ token: t })]);
    expect((await org.get(`/api/teams/${c.id}/coupons`)).body.data).toHaveLength(c.members.length * 2);
  });
  it('rejects a revoked pass and prevents double redemption', async () => {
    const coupon = (await org.get(`/api/teams/${teamId}/coupons`)).body.data[0];
    expect((await vol.patch(`/api/coupons/${coupon.id}/redeem`)).status).toBe(200);
    expect((await vol.patch(`/api/coupons/${coupon.id}/redeem`)).status).toBe(409);
    await org.post(`/api/teams/${teamId}/qr-pass`).send({ action: 'revoke' });
    const r = await vol.post('/api/check-in/scan').send({ token });
    expect(r.body.code).toBe('REVOKED_PASS');
  });
});

describe('evaluation sheets and results', () => {
  it('downloads a PDF', async () => {
    const r = await org.get(`/api/events/${eventId}/evaluation-sheets.pdf`).buffer(true).parse((res, cb) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch(/pdf/);
    expect(r.body.slice(0, 4).toString()).toBe('%PDF');
  });
  it('keeps results private until published', async () => {
    await org.post(`/api/teams/${teamId}/result`).send({ totalScore: 91, result: 'SELECTED', judgeRemarks: 'private remark' }).expect(201);
    const before = (await request(app).get(`/api/events/${eventId}/results`)).body.data;
    expect(before.find((x) => x.teamName === `Test Team ${suffix}`)).toBeUndefined();
    await org.patch(`/api/teams/${teamId}/result/publish`).send({ publish: true }).expect(200);
    const after = (await request(app).get(`/api/events/${eventId}/results`)).body.data;
    const row = after.find((x) => x.teamName === `Test Team ${suffix}`);
    expect(row.result).toBe('SELECTED');
    expect(JSON.stringify(after)).not.toContain('private remark');
  });
});
