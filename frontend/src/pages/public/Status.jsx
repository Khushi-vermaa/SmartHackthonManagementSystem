import { useState } from 'react';
import { Link } from 'react-router-dom';
import { get, patch } from '../../api/client.js';
import { Badge, Button, ErrorBox, Field, Empty, useAction, useToast } from '../../components/ui.jsx';
import { fmtDateTime } from '../../utils/format.js';

export default function Status() {
  const [f, setF] = useState({ code: '', email: '' });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [joins, setJoins] = useState(null);
  const [run] = useAction();
  const toast = useToast();

  const load = async () => {
    const r = await get(`/teams/registration-status/${encodeURIComponent(f.code.trim())}`, { email: f.email.trim() });
    setData(r.data);
    get(`/team-lookup/${encodeURIComponent(f.code.trim())}/join-requests`, { email: f.email.trim() }).then((j) => setJoins(j.data)).catch(() => setJoins([]));
  };
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { await load(); } catch (err) { setData(null); setError(err.userMessage); } finally { setBusy(false); }
  };
  const decide = (id, status) => run(async () => {
    await patch(`/join-requests/${id}`, { status, registrationCode: f.code.trim(), email: f.email.trim() });
    await load();
  }, status === 'ACCEPTED' ? 'Member added to your team' : 'Request rejected');
  const toggleLooking = () => run(async () => {
    await patch(`/team-lookup/${encodeURIComponent(f.code.trim())}/looking`, { email: f.email.trim(), value: !data.lookingForMembers });
    await load();
  }, 'Updated');

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-extrabold">My registration</h1>
      <p className="mt-1 text-sm text-slate-600">Enter your registration code and the team leader's email.</p>
      <form onSubmit={submit} className="card mt-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Registration code"><input className="input uppercase" required placeholder="SH-XXXXXX" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
        <Field label="Leader's email"><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Button type="submit" loading={busy}>Check status</Button>
      </form>
      {error && <div className="mt-4"><ErrorBox message={error} /></div>}

      {data && (
        <div className="mt-6 space-y-4">
          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-extrabold">{data.teamName}</h2><p className="text-sm text-slate-600">{data.event.name}</p></div><Badge s={data.status} /></div>
            {data.status === 'PENDING' && <p className="mt-3 text-sm text-slate-600">Your registration is waiting for organizer review.</p>}
            {data.status === 'REJECTED' && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800"><b>Reason:</b> {data.reviewNote}</p>}
            {data.status === 'APPROVED' && (
              <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
                {data.qr ? <img src={data.qr} alt="Team QR pass" className="h-48 w-48 rounded-xl border border-slate-200" /> : <div className="grid h-48 w-48 place-items-center rounded-xl bg-slate-100 p-3 text-center text-sm text-slate-500">QR pass unavailable. Contact the organizer.</div>}
                <div className="space-y-2 text-sm"><div><span className="text-slate-500">Seat</span><div className="text-lg font-bold">{data.seat || 'Not allocated yet'}</div></div>
                  <div><span className="text-slate-500">Venue</span><div className="font-semibold">{data.event.venue}</div></div>
                  <p className="text-slate-600">Show this QR at the volunteer desk. Keep it private, since anyone with it can check your team in.</p>
                  <div>{data.checkedIn ? <Badge s="APPROVED">Checked in</Badge> : <Badge s="PENDING">Not checked in yet</Badge>}</div></div>
              </div>
            )}
          </div>

          <div className="card"><h3 className="font-bold">Members</h3>
            <ul className="mt-2 divide-y divide-slate-100">{data.members.map((m) => (
              <li key={m.id} className="py-3 text-sm"><div className="font-semibold">{m.name}{m.isLeader && ' (leader)'} <span className="font-normal text-slate-500">· {m.college}</span></div>
                {m.coupons.length > 0 && <div className="mt-1 flex flex-wrap gap-2">{m.coupons.map((c) => <span key={c.code} className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs">{c.type}: {c.code} <Badge s={c.status} /></span>)}</div>}</li>))}</ul>
            {!data.checkedIn && data.status === 'APPROVED' && <p className="mt-2 text-xs text-slate-500">Food and Wi-Fi coupon codes appear here after check-in.</p>}
          </div>

          {data.status !== 'REJECTED' && (
            <div className="card"><div className="flex items-center justify-between gap-3"><div><h3 className="font-bold">Looking for members</h3><p className="text-sm text-slate-600">{data.lookingForMembers ? 'Students can see your team and send join requests.' : 'Turn on to let other students ask to join.'}</p></div>
              <Button className="btn-ghost" onClick={toggleLooking}>{data.lookingForMembers ? 'Turn off' : 'Turn on'}</Button></div>
              {joins?.length > 0 && <ul className="mt-4 divide-y divide-slate-100">{joins.map((j) => (
                <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div><b>{j.name}</b> <span className="text-slate-500">· {j.college} · {j.preferredRole}</span><div className="text-slate-600">Skills: {j.skills}</div>{j.message && <div className="text-slate-500">"{j.message}"</div>}</div>
                  {j.status === 'PENDING' ? <div className="flex gap-2"><Button className="btn-primary btn-sm" onClick={() => decide(j.id, 'ACCEPTED')}>Accept</Button><Button className="btn-ghost btn-sm" onClick={() => decide(j.id, 'REJECTED')}>Reject</Button></div> : <Badge s={j.status} />}</li>))}</ul>}
            </div>
          )}

          <div className="card"><h3 className="font-bold">Updates</h3>
            {data.notifications.length ? <ul className="mt-2 space-y-2 text-sm">{data.notifications.map((n) => <li key={n.id}><b>{n.title}</b> <span className="text-xs text-slate-500">{fmtDateTime(n.createdAt)}</span><div className="text-slate-600">{n.message}</div></li>)}</ul> : <Empty title="No updates yet" />}</div>
        </div>
      )}
      {!data && !error && <p className="mt-6 text-sm text-slate-500">Not registered yet? <Link className="font-semibold text-brand-600" to="/events">Browse events</Link>.</p>}
    </div>
  );
}
