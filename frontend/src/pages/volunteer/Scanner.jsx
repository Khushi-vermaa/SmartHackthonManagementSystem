import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Search } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import { get, patch, post } from '../../api/client.js';
import QrScanner from '../../components/QrScanner.jsx';
import { Async, Badge, Button, Empty, Field, useAction, useToast } from '../../components/ui.jsx';
import { fmtDate, fmtDateTime } from '../../utils/format.js';

export default function Scanner() {
  const events = useFetch('/dashboard/volunteer');
  const [eventId, setEventId] = useState(null);
  const [result, setResult] = useState(null);
  const [failure, setFailure] = useState(null);
  const [manual, setManual] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [run] = useAction();
  const toast = useToast();
  useEffect(() => { if (!eventId && events.data?.length) setEventId(events.data[0].id); }, [events.data, eventId]);
  const recent = useFetch(eventId ? `/events/${eventId}/check-ins` : null, { limit: 8 });
  const ev = events.data?.find((e) => e.id === eventId);

  const scan = async (token) => {
    setBusy(true); setFailure(null); setResult(null);
    try {
      const r = await post('/check-in/scan', { token: token.trim(), eventId });
      setResult(r.data); recent.reload(); events.reload();
      r.data.alreadyCheckedIn ? toast.error('Already checked in. Showing the existing record.') : toast.success('Check-in successful');
    } catch (e) { setFailure({ message: e.userMessage, code: e.code }); } finally { setBusy(false); }
  };
  const lookup = async (e) => {
    e.preventDefault(); setFailure(null); setResult(null);
    try { setResult((await get('/check-in/lookup', { code })).data); } catch (err) { setFailure({ message: err.userMessage, code: err.code }); }
  };
  const redeem = (c) => run(async () => { await patch(`/coupons/${c.id}/redeem`); setResult((await get('/check-in/lookup', { code: result.team.registrationCode })).data); }, 'Coupon redeemed');

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-extrabold">Check-in desk</h1>
      <Async state={events} rows={2}>
        {!events.data?.length ? <Empty title="No assigned events" hint="Ask an organizer to assign you to an event." /> : (
          <>
            <div className="card space-y-2">
              <Field label="Event"><select className="input" value={eventId || ''} onChange={(e) => { setEventId(Number(e.target.value)); setResult(null); setFailure(null); }}>{events.data.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
              {ev && <p className="text-xs text-slate-500">{ev.venue} · {fmtDate(ev.startDate)} · {ev.checkedInTeams} of {ev.approvedTeams} teams checked in</p>}
              <p className="text-sm text-slate-600">Ask the team to show the QR on their status page, then press Start and point the camera at it.</p>
            </div>
            <div className="card space-y-4">
              <QrScanner onScan={scan} disabled={busy || !eventId} />
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (manual) scan(manual); }}>
                <input className="input" placeholder="Camera not working? Paste the pass token" value={manual} onChange={(e) => setManual(e.target.value)} aria-label="Manual token" />
                <Button type="submit" loading={busy} className="btn-ghost">Verify</Button>
              </form>
              <form className="flex gap-2" onSubmit={lookup}>
                <input className="input uppercase" placeholder="Search by registration code" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Registration code" />
                <button className="btn-ghost" type="submit"><Search className="h-4 w-4" />Find</button>
              </form>
            </div>
          </>
        )}
      </Async>

      {failure && <div role="alert" className="flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800"><XCircle className="h-6 w-6 shrink-0" /><div><div className="font-bold">Cannot check in</div><div className="text-sm">{failure.message}</div></div></div>}

      {result && (
        <div className="card space-y-4">
          <div className={result.alreadyCheckedIn || result.status ? 'flex items-center gap-3' : 'flex items-center gap-3 text-emerald-700'}>
            {result.checkIn ? <CheckCircle2 className="h-7 w-7 text-emerald-600" /> : <Badge s={result.status || 'PENDING'} />}
            <div><div className="text-lg font-extrabold">{result.team.teamName}</div>
              <div className="text-sm text-slate-600">{result.alreadyCheckedIn ? 'Already checked in' : result.checkIn ? 'Checked in just now' : 'Not checked in yet'}{result.checkIn && ` · by ${result.checkIn.by} at ${fmtDateTime(result.checkIn.checkedInAt)}`}</div></div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm"><div><div className="text-slate-500">Registration code</div><div className="font-mono font-bold">{result.team.registrationCode}</div></div><div><div className="text-slate-500">Seat</div><div className="text-lg font-bold">{result.team.seat || 'Not allocated'}</div></div></div>
          <ul className="divide-y divide-slate-100">{result.members.map((m) => (
            <li key={m.id} className="py-2 text-sm"><div className="font-semibold">{m.name}{m.isLeader && ' (leader)'} <span className="font-normal text-slate-500">· {m.college}</span></div>
              <div className="mt-1 flex flex-wrap gap-2">{m.coupons.map((c) => <span key={c.id} className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-2 py-1 text-xs">{c.type} <Badge s={c.status} />{c.status === 'ISSUED' && <button className="font-semibold text-brand-600" onClick={() => redeem(c)}>Redeem</button>}</span>)}
                {!m.coupons.length && <span className="text-xs text-slate-400">No coupons yet</span>}</div></li>))}</ul>
          <p className="text-xs text-slate-500">{result.couponSummary.issued} coupons issued for this team.</p>
        </div>
      )}

      <section><h2 className="mb-2 font-bold">Recent check-ins</h2>
        <Async state={recent} rows={2}>{recent.data?.checkIns.length ? <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">{recent.data.checkIns.map((c) => <li key={c.id} className="flex items-center justify-between p-3 text-sm"><span><b>{c.teamName}</b> <span className="text-slate-500">· {c.seat || 'no seat'}</span></span><span className="text-xs text-slate-500">{fmtDateTime(c.checkedInAt)}</span></li>)}</ul> : <p className="text-sm text-slate-500">No check-ins yet.</p>}</Async></section>
    </div>
  );
}
