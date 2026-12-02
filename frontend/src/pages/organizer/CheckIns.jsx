import { useState } from 'react';
import useFetch from '../../hooks/useFetch.js';
import useEventPicker from '../../hooks/useEventPicker.js';
import { patch } from '../../api/client.js';
import { Async, Badge, Button, EventSelect, Pagination, StatCard, Table, useAction } from '../../components/ui.jsx';
import { fmtDateTime } from '../../utils/format.js';
import { QrCode, Utensils, Wifi } from 'lucide-react';

export default function CheckIns() {
  const { events, eventId, setEventId } = useEventPicker();
  const [f, setF] = useState({ type: '', status: '', q: '', page: 1 });
  const ci = useFetch(eventId ? `/events/${eventId}/check-ins` : null);
  const cp = useFetch(eventId ? `/events/${eventId}/coupons` : null, Object.fromEntries(Object.entries(f).filter(([, v]) => v)));
  const [run] = useAction();
  const s = cp.meta?.stats;
  const redeem = (c) => run(async () => { await patch(`/coupons/${c.id}/redeem`); cp.reload(); }, 'Coupon redeemed');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value, page: 1 });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">Check-ins and coupons</h1><EventSelect events={events.data} value={eventId} onChange={setEventId} /></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Teams checked in" value={ci.data?.checkIns.length} icon={QrCode} />
        <StatCard label="Food coupons (issued / redeemed)" value={s ? `${s.FOOD.ISSUED + s.FOOD.REDEEMED} / ${s.FOOD.REDEEMED}` : '-'} icon={Utensils} />
        <StatCard label="Wi-Fi coupons (issued / redeemed)" value={s ? `${s.WIFI.ISSUED + s.WIFI.REDEEMED} / ${s.WIFI.REDEEMED}` : '-'} icon={Wifi} />
      </div>
      <section><h2 className="mb-2 font-bold">Successful check-ins</h2>
        <Async state={ci}><Table rows={ci.data?.checkIns} cols={[{ h: 'Team', r: (c) => <div><b>{c.teamName}</b><div className="font-mono text-xs text-slate-500">{c.registrationCode}</div></div> }, { h: 'Members', r: (c) => c.members }, { h: 'Seat', r: (c) => c.seat || '-' }, { h: 'Volunteer', r: (c) => c.volunteer }, { h: 'Time', r: (c) => fmtDateTime(c.checkedInAt) }]} /></Async></section>
      <section><h2 className="mb-2 font-bold">Recent failed scans</h2>
        <Async state={ci}><Table rows={ci.data?.failedScans} empty={<p className="text-sm text-slate-500">No failed scans.</p>} cols={[{ h: 'Reason', r: (x) => <Badge s="REJECTED">{x.outcome}</Badge> }, { h: 'Volunteer', r: (x) => x.volunteer }, { h: 'Time', r: (x) => fmtDateTime(x.createdAt) }]} /></Async></section>
      <section><h2 className="mb-2 font-bold">Coupons</h2>
        <div className="mb-3 grid gap-3 sm:grid-cols-3"><input className="input" placeholder="Code, member or team" value={f.q} onChange={set('q')} /><select className="input" value={f.type} onChange={set('type')}><option value="">All types</option><option>FOOD</option><option>WIFI</option></select><select className="input" value={f.status} onChange={set('status')}><option value="">All statuses</option><option>ISSUED</option><option>REDEEMED</option><option>CANCELLED</option></select></div>
        <Async state={cp}><Table rows={cp.data} cols={[{ h: 'Member', r: (c) => <div>{c.teamMember.name}<div className="text-xs text-slate-500">{c.teamMember.team.teamName}</div></div> }, { h: 'Type', r: (c) => c.type }, { h: 'Code', r: (c) => <span className="font-mono text-xs">{c.code}</span> }, { h: 'Status', r: (c) => <Badge s={c.status} /> }, { h: '', r: (c) => c.status === 'ISSUED' && <Button className="btn-ghost btn-sm" onClick={() => redeem(c)}>Redeem</Button> }]} />
          <Pagination meta={cp.meta} onPage={(page) => setF({ ...f, page })} /></Async></section>
    </div>
  );
}
