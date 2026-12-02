import { useState } from 'react';
import { Download, RefreshCw, ShieldOff } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import { get, patch, post } from '../../api/client.js';
import { Async, Badge, Button, ConfirmDialog, Empty, Field, Modal, Pagination, Table, useAction } from '../../components/ui.jsx';
import { fmtDateTime } from '../../utils/format.js';

export default function TeamsAdmin() {
  const events = useFetch('/events');
  const [f, setF] = useState({ eventId: '', status: '', checkedIn: '', q: '', college: '', page: 1 });
  const params = Object.fromEntries(Object.entries({ ...f, pageSize: 10 }).filter(([, v]) => v));
  const teams = useFetch('/teams', params);
  const [sel, setSel] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value, page: 1 });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Teams</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <input className="input" placeholder="Team name or code" value={f.q} onChange={set('q')} aria-label="Search teams" />
        <select className="input" value={f.eventId} onChange={set('eventId')} aria-label="Event"><option value="">All events</option>{events.data?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
        <select className="input" value={f.status} onChange={set('status')} aria-label="Status"><option value="">Any status</option><option>PENDING</option><option>APPROVED</option><option>REJECTED</option></select>
        <select className="input" value={f.checkedIn} onChange={set('checkedIn')} aria-label="Check-in"><option value="">Any check-in</option><option value="true">Checked in</option><option value="false">Not checked in</option></select>
        <input className="input" placeholder="College" value={f.college} onChange={set('college')} aria-label="College" />
      </div>
      <Async state={teams}>
        <Table rows={teams.data} empty={<Empty title="No teams match" hint="Adjust the filters, or wait for registrations." />}
          cols={[
            { h: 'Team', r: (t) => <div><div className="font-semibold">{t.teamName}</div><div className="font-mono text-xs text-slate-500">{t.registrationCode}</div></div> },
            { h: 'Event', r: (t) => t.event.name }, { h: 'Members', r: (t) => t.members.length },
            { h: 'Colleges', r: (t) => [...new Set(t.members.map((m) => m.college.name))].join(', ') },
            { h: 'Status', r: (t) => <Badge s={t.registrationStatus} /> }, { h: 'Seat', r: (t) => t.seat || '-' },
            { h: 'Check-in', r: (t) => (t.checkIn ? <Badge s="APPROVED">Checked in</Badge> : '-') },
            { h: '', r: (t) => <button className="btn-ghost btn-sm" onClick={() => setSel(t.id)}>Review</button> },
          ]} />
        <Pagination meta={teams.meta} onPage={(page) => setF({ ...f, page })} />
      </Async>
      {sel && <TeamModal id={sel} onClose={() => setSel(null)} onChange={teams.reload} />}
    </div>
  );
}

function TeamModal({ id, onClose, onChange }) {
  const team = useFetch(`/teams/${id}`);
  const t = team.data;
  const seats = useFetch(t ? `/events/${t.eventId}/workstations` : null);
  const [run, busy] = useAction();
  const [reject, setReject] = useState(null);
  const [qr, setQr] = useState(null);
  const [moveTo, setMoveTo] = useState('');
  const done = () => { team.reload(); seats.reload(); onChange(); };

  const approve = () => run(async () => { const r = await patch(`/teams/${id}/approve`, {}); setQr(r.data); done(); }, 'Team approved, seat allocated and QR issued');
  const showQr = () => run(async () => setQr((await get(`/teams/${id}/qr-pass`)).data));
  const qrAction = (action) => run(async () => { const r = await post(`/teams/${id}/qr-pass`, { action }); if (action === 'regenerate') setQr(r.data); else setQr(null); done(); }, action === 'regenerate' ? 'New QR pass issued. The old one no longer works' : 'QR pass revoked');
  const allocate = () => run(async () => { await post(`/teams/${id}/allocate`, moveTo ? { workstationId: Number(moveTo) } : {}); done(); }, 'Workstation allocated');
  const realloc = () => run(async () => { await patch(`/teams/${id}/reallocate`, moveTo ? { workstationId: Number(moveTo) } : {}); setMoveTo(''); done(); }, 'Team moved to the new workstation');
  const doReject = async () => { const r = await run(() => patch(`/teams/${id}/reject`, { reason: reject.reason }), 'Team rejected'); if (r) { setReject(null); done(); } };
  const free = seats.data?.filter((w) => w.status === 'AVAILABLE') || [];

  return (
    <Modal open onClose={onClose} title={t?.teamName || 'Team'} wide>
      <Async state={team}>
        {t && <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-3"><Badge s={t.registrationStatus} /><span className="font-mono text-slate-500">{t.registrationCode}</span><span className="text-slate-500">{t.event.name}</span></div>
          {t.registrationStatus === 'REJECTED' && <p className="rounded-lg bg-red-50 p-3 text-red-800"><b>Rejection reason:</b> {t.reviewNote}</p>}
          {t.reviewedBy && <p className="text-xs text-slate-500">Reviewed by {t.reviewedBy.name} on {fmtDateTime(t.reviewedAt)}</p>}

          <div><h3 className="mb-1 font-bold">Members</h3><Table rows={t.members} cols={[{ h: 'Name', r: (m) => <>{m.name}{m.isLeader && <b> (leader)</b>}</> }, { h: 'College', r: (m) => m.college.name }, { h: 'Contact', r: (m) => `${m.email} · ${m.phone}` }, { h: 'Student ID', r: (m) => m.studentId }, { h: 'Skills', r: (m) => m.skills }]} /></div>

          {t.project && <div className="card space-y-1"><h3 className="font-bold">{t.project.projectTitle}</h3><p><b>Problem:</b> {t.project.problemStatement}</p><p><b>Solution:</b> {t.project.proposedSolution}</p>
            <a className="btn-ghost btn-sm mt-2" href={`/api/teams/${id}/project/download`}><Download className="h-4 w-4" />Download {t.project.originalFileName}</a></div>}

          <div className="card space-y-3"><h3 className="font-bold">Seat and QR pass</h3>
            <p>Seat: <b>{t.seat || 'not allocated'}</b>{t.checkIn && <> · Checked in by {t.checkIn.volunteer.name} at {fmtDateTime(t.checkIn.checkedInAt)}</>}</p>
            {t.registrationStatus === 'APPROVED' && <>
              <div className="flex flex-wrap items-end gap-2">
                <select className="input max-w-xs" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="Workstation"><option value="">Next available seat</option>{free.map((w) => <option key={w.id} value={w.id}>Room {w.room.roomNumber} / Seat {w.workstationNumber}</option>)}</select>
                {t.allocation ? <Button className="btn-ghost" loading={busy} onClick={realloc}><RefreshCw className="h-4 w-4" />Move team</Button> : <Button loading={busy} onClick={allocate}>Allocate seat</Button>}
              </div>
              <div className="flex flex-wrap gap-2"><Button className="btn-ghost" onClick={showQr}>Show QR</Button><Button className="btn-ghost" loading={busy} onClick={() => qrAction('regenerate')}>Regenerate QR</Button><Button className="btn-ghost" loading={busy} onClick={() => qrAction('revoke')}><ShieldOff className="h-4 w-4" />Revoke</Button>
                <span className="self-center text-xs text-slate-500">Pass: {t.qrPass?.isActive ? 'active' : 'revoked'}</span></div>
              {qr?.qr && <div className="flex items-center gap-4"><img src={qr.qr} alt="QR pass" className="h-40 w-40 rounded-lg border" /><div className="text-xs text-slate-500">Manual token (for the volunteer fallback field):<div className="mt-1 break-all rounded bg-slate-100 p-2 font-mono">{qr.token}</div></div></div>}
            </>}
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            {t.registrationStatus !== 'REJECTED' && !t.checkIn && <button className="btn-danger" onClick={() => setReject({ reason: '' })}>Reject</button>}
            {t.registrationStatus !== 'APPROVED' && <Button loading={busy} onClick={approve}>Approve and allocate seat</Button>}
          </div>
        </div>}
      </Async>
      <ConfirmDialog open={!!reject} title="Reject this team?" danger confirmLabel="Reject team" message="The team will see this reason on its status page. If it had a seat, the seat is released." onClose={() => setReject(null)} onConfirm={doReject}>
        <Field label="Reason (required)"><textarea className="input mt-2" rows={3} value={reject?.reason || ''} onChange={(e) => setReject({ reason: e.target.value })} /></Field>
      </ConfirmDialog>
    </Modal>
  );
}
