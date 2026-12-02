# SmartHack: Intelligent Hackathon Registration, Verification and Venue Management

Full-stack app: React + Vite + Tailwind (frontend), Node + Express + Prisma + MySQL (backend).

## 1. Setup

Requirements: Node 18+, MySQL 8.

```bash
# database
mysql -u root -p -e "CREATE DATABASE smarthack CHARACTER SET utf8mb4;"

# backend
cd backend
cp ../.env.example .env        # edit DATABASE_URL, JWT_SECRET, QR_SECRET
npm install
npx prisma migrate dev --name init   # creates tables (and the migrations/ folder)
npm run seed                         # demo data, prints demo QR tokens
npm run dev                          # http://localhost:4000

# frontend (second terminal)
cd frontend
npm install
npm run dev                          # http://localhost:5173 (proxies /api to :4000)
```

Demo logins (development only, set in `.env`): `organizer@smarthack.dev / Organizer@123`,
`volunteer1@smarthack.dev / Volunteer@123`.

## 2. Try the full workflow
1. Log in as organizer, open **Events**, create/open an event (the seed already has one).
2. As a visitor, open **Events > Register team**, fill 4 steps, upload a `.pptx`. Save the registration code.
3. Organizer > **Teams** > Review > *Approve and allocate seat*. A seat and QR are created. If no seat is free, approval rolls back and the team stays PENDING with a clear message.
4. Visitor > **My registration** (code + leader email): see seat and QR.
5. Volunteer > **Scanner**: scan the QR (or paste the token). One check-in plus FOOD and WIFI coupons per member. Scan again: same record, nothing duplicated.
6. Organizer > **Judging and results**: download evaluation PDF, enter scores, publish. Public **Results** shows only published rows.

## 3. Design decisions (useful for your viva)
| Topic | Decision |
|---|---|
| Auth | JWT in an **httpOnly cookie** (not localStorage), bcrypt hashes, role checks on the server for every route, deactivated accounts blocked immediately |
| Participants | No accounts. Status lookup needs **registration code + leader email**; failures return one generic message |
| QR token | HMAC(secret, teamId + nonce). Carries no personal data. DB stores only the **SHA-256 hash**; regenerate = new nonce, old QR stops working |
| Check-in safety | `CheckIn.teamId` UNIQUE and `Coupon(teamMemberId,type)` UNIQUE inside one transaction, so simultaneous scans cannot duplicate |
| Seat allocation | `UPDATE workstation SET status='OCCUPIED' WHERE id=? AND status='AVAILABLE'` succeeds for only one caller; approval + seat + QR are one transaction |
| One leader | `TeamMember.leaderKey` UNIQUE (= teamId for the leader, NULL otherwise) plus service validation |
| Team size | Checked at registration and again (with a row lock) when join requests are accepted |
| Uploads | Extension, MIME and file-signature check; random stored names; not served statically; organizer-only download route |
| Public data | Looking-for-members list hides codes, emails and phones; public results hide remarks and notes |

Deliberate simplifications: registration code lookup uses the leader email (no OTP). Volunteer password reset is organizer-set temporary password. No email sending (in-app notifications only). Participants from new colleges are created by name on registration.

## 4. Tests
```bash
cd backend
npm test            # unit tests run anywhere; tests/api.test.js needs a migrated + seeded TEST database
```
Use a separate `DATABASE_URL` for tests. The seed wipes the database.

## 5. Production
- `NODE_ENV=production`, strong `JWT_SECRET`/`QR_SECRET`, `CLIENT_ORIGIN` set, HTTPS in front (cookies become `secure`).
- `cd frontend && npm run build`, then the backend serves `frontend/dist` itself (one origin).
- `npx prisma migrate deploy`. Do NOT run the seed in production.
- Back up `backend/uploads/` along with the database.

## 6. API summary
All responses: `{ success, data, meta? }` or `{ success:false, message, code, errors? }`.

| Area | Endpoints |
|---|---|
| Auth | POST `/api/auth/login`, POST `/api/auth/logout`, GET `/api/auth/me` |
| Colleges | GET/POST `/api/colleges`, GET/PATCH `/api/colleges/:id` |
| Events | GET/POST `/api/events`, GET/PATCH `/api/events/:id`, PATCH `/api/events/:id/status` |
| Teams | POST `/api/events/:eventId/teams` (multipart `data`+`ppt`), GET `/api/teams`, GET `/api/events/:eventId/teams`, GET `/api/teams/:id`, GET `/api/teams/registration-status/:code?email=`, PATCH `/api/teams/:id/approve`, `/reject` |
| Projects | GET/POST `/api/teams/:teamId/project`, GET `/api/teams/:teamId/project/download` |
| Staff | GET/POST `/api/staff`, PATCH `/api/staff/:id`, POST/DELETE `/api/events/:eventId/staff[/:staffUserId]` |
| Rooms | GET/POST `/api/events/:eventId/rooms`, PATCH `/api/rooms/:id`, POST `/api/rooms/:roomId/workstations`, PATCH `/api/workstations/:id`, GET `/api/events/:eventId/workstations`, POST `/api/teams/:teamId/allocate`, PATCH `/api/teams/:teamId/reallocate` |
| QR / check-in | GET/POST `/api/teams/:teamId/qr-pass`, POST `/api/check-in/scan`, GET `/api/check-in/lookup?code=`, GET `/api/events/:eventId/check-ins` |
| Coupons | GET `/api/teams/:teamId/coupons`, GET `/api/events/:eventId/coupons`, PATCH `/api/coupons/:id/redeem` |
| Judging | GET `/api/events/:eventId/evaluation-sheets.pdf[?teamIds=1,2]`, POST/PATCH `/api/teams/:teamId/result`, PATCH `.../result/publish`, GET `/api/events/:eventId/results[?all=1]` |
| Team finding | GET `/api/events/:eventId/looking-teams`, POST/GET `/api/events/:eventId/join-requests`, PATCH `/api/join-requests/:id`, POST/GET `/api/events/:eventId/individual-requests`, PATCH `/api/individual-requests/:id`, GET `/api/events/:eventId/my-requests?email=`, leader tools under `/api/team-lookup/:code/...` |
| Dashboard | GET `/api/dashboard/organizer`, GET `/api/dashboard/volunteer`, GET `/api/public/stats` |
