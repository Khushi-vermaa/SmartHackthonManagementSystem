import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { env, clientDist } from './config/env.js';
import { errorHandler, notFound } from './utils/errorHandler.js';

import auth from './modules/auth/auth.routes.js';
import colleges from './modules/colleges/colleges.routes.js';
import events from './modules/events/events.routes.js';
import staff from './modules/staff/staff.routes.js';
import teams from './modules/teams/teams.routes.js';
import projects from './modules/projects/projects.routes.js';
import rooms from './modules/rooms/rooms.routes.js';
import allocations from './modules/allocations/allocations.routes.js';
import qr from './modules/qr/qr.routes.js';
import checkin from './modules/checkin/checkin.routes.js';
import coupons from './modules/coupons/coupons.routes.js';
import sheets from './modules/evaluation-sheets/sheets.routes.js';
import results from './modules/results/results.routes.js';
import join from './modules/join-requests/join.routes.js';
import dashboard from './modules/dashboard/dashboard.routes.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()), credentials: true }));
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => res.json({ success: true, data: { status: 'ok' } }));
// Note: /uploads is intentionally NOT served statically. Files are only reachable through the protected download route.
for (const router of [auth, colleges, events, staff, teams, projects, rooms, allocations, qr, checkin, coupons, sheets, results, join, dashboard]) {
  app.use('/api', router);
}
app.use('/api', notFound);

// In production the built React app can be served by the same server (same origin => cookies just work).
if (env.NODE_ENV === 'production' && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use(errorHandler);
export default app;
