import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { prisma } from '../../lib/prisma.js';
import { HttpError, asyncHandler, parseId } from '../../utils/http.js';
import { requireAuth } from '../../middleware/auth.js';
import { allocInclude, seatLabel } from '../../services/allocation.service.js';

const r = Router();
const CRITERIA = ['Innovation & originality', 'Technical implementation', 'Feasibility & real-world impact', 'Presentation & demo', 'Teamwork & process'];
const MAX_EACH = 20;

function drawSheet(doc, event, team) {
  const L = 40, W = 515;
  doc.font('Helvetica-Bold').fontSize(18).fillColor('#0f172a').text(event.name, L, 40, { width: W, align: 'center' });
  doc.font('Helvetica').fontSize(11).fillColor('#475569').text('Project Evaluation Sheet', L, doc.y + 2, { width: W, align: 'center' });
  let y = doc.y + 18;
  const info = [
    ['Team name', team.teamName], ['Registration code', team.registrationCode],
    ['Project title', team.project?.projectTitle || '-'], ['Workstation', seatLabel(team.allocation) || 'Not allocated'],
  ];
  for (const [k, v] of info) {
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text(k, L, y, { width: 125 });
    doc.font('Helvetica').text(v, L + 130, y, { width: W - 130 });
    y = Math.max(doc.y, y + 14) + 4;
  }
  y += 4;
  doc.font('Helvetica-Bold').fontSize(11).text('Team members', L, y); y = doc.y + 4;
  team.members.forEach((m, i) => {
    doc.font('Helvetica').fontSize(10).text(`${i + 1}. ${m.name}${m.isLeader ? ' (leader)' : ''}  -  ${m.college.name}`, L, y, { width: W });
    y = doc.y + 2;
  });
  y += 12;

  // Criteria table: names and maximum marks are printed, every score cell is left blank for the judge.
  const cols = [L, L + 260, L + 340, L + 425], rowH = 32;
  doc.rect(L, y, W, 24).fill('#e2e8f0').fillColor('#0f172a');
  doc.font('Helvetica-Bold').fontSize(10);
  ['Criteria', 'Max marks', 'Score', 'Comments'].forEach((h, i) => doc.text(h, cols[i] + 6, y + 7, { width: 120 }));
  y += 24;
  [...CRITERIA, 'TOTAL'].forEach((c, i) => {
    const total = c === 'TOTAL';
    doc.rect(L, y, W, rowH).strokeColor('#94a3b8').stroke();
    cols.slice(1).forEach((x) => doc.moveTo(x, y).lineTo(x, y + rowH).stroke());
    doc.font(total ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor('#0f172a')
      .text(c, cols[0] + 6, y + 11, { width: 245 }).text(String(total ? MAX_EACH * CRITERIA.length : MAX_EACH), cols[1] + 6, y + 11);
    y += rowH;
  });
  y += 16;
  doc.font('Helvetica-Bold').fontSize(11).text('Judge remarks', L, y); y += 16;
  for (let i = 0; i < 4; i++) { doc.moveTo(L, y + 16).lineTo(L + W, y + 16).strokeColor('#94a3b8').stroke(); y += 22; }
  y += 14;
  doc.font('Helvetica-Bold').fontSize(10).text('Judge name:', L, y).text('Signature:', L + 290, y);
  doc.moveTo(L + 70, y + 12).lineTo(L + 270, y + 12).stroke().moveTo(L + 355, y + 12).lineTo(L + W, y + 12).stroke();
}

r.get('/events/:eventId/evaluation-sheets.pdf', requireAuth('ORGANIZER'), asyncHandler(async (req, res) => {
  const eventId = parseId(req.params.eventId);
  const ids = String(req.query.teamIds || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw new HttpError(404, 'Event not found', 'NOT_FOUND');
  const teams = await prisma.team.findMany({
    where: { eventId, registrationStatus: 'APPROVED', ...(ids.length && { id: { in: ids } }) },
    orderBy: { teamName: 'asc' },
    include: { project: true, allocation: { include: allocInclude }, members: { orderBy: { isLeader: 'desc' }, include: { college: true } } },
  });
  if (!teams.length) throw new HttpError(404, 'No approved teams to print', 'NOT_FOUND');
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `${event.name} evaluation sheets` } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="evaluation-sheets-event-${eventId}.pdf"`);
  doc.pipe(res);
  teams.forEach((t, i) => { if (i) doc.addPage(); drawSheet(doc, event, t); });
  doc.end();
}));
export default r;
