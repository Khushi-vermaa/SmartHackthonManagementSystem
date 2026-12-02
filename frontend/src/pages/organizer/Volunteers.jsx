import { useState } from 'react';
import { Plus } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import { del, patch, post } from '../../api/client.js';
import { Async, Badge, Button, Empty, Field, Modal, Table, useAction } from '../../components/ui.jsx';

export default function Volunteers() {
  const staff = useFetch('/staff');
  const events = useFetch('/events');
  const [form, setForm] = useState(null);
  const [pw, setPw] = useState(null);
  const [assign, setAssign] = useState(null);
  const [run, busy] = useAction();
  const refresh = () => staff.reload();

  const create = async (e) => { e.preventDefault(); const r = await run(() => post('/staff', form), 'Volunteer created'); if (r) { setForm(null); refresh(); } };
  const toggle = (v) => run(async () => { await patch(`/staff/${v.id}`, { isActive: !v.isActive }); refresh(); }, v.isActive ? 'Account deactivated' : 'Account activated');
  const reset = async (e) => { e.preventDefault(); const r = await run(() => patch(`/staff/${pw.id}`, { password: pw.password }), 'Password reset. Share the temporary password securely'); if (r) setPw(null); };
  const doAssign = async (e) => { e.preventDefault(); const r = await run(() => post(`/events/${assign.eventId}/staff`, { staffUserId: assign.v.id }), 'Volunteer assigned'); if (r) { setAssign(null); refresh(); } };
  const unassign = (v, eventId) => run(async () => { await del(`/events/${eventId}/staff/${v.id}`); refresh(); }, 'Assignment removed');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-extrabold">Volunteers</h1><button className="btn-primary" onClick={() => setForm({ name: '', email: '', password: '', eventIds: [] })}><Plus className="h-4 w-4" />New volunteer</button></div>
      <Async state={staff}>
        <Table rows={staff.data} empty={<Empty title="No volunteers yet" hint="Create accounts for the people who will scan QR passes at the door." />}
          cols={[
            { h: 'Name', r: (v) => <div><div className="font-semibold">{v.name}</div><div className="text-xs text-slate-500">{v.email}</div></div> },
            { h: 'Events', r: (v) => v.eventStaff.length ? <div className="flex flex-wrap gap-1">{v.eventStaff.map((s) => <span key={s.eventId} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs">{s.event.name}<button className="text-red-600" onClick={() => unassign(v, s.eventId)} aria-label={`Remove from ${s.event.name}`}>×</button></span>)}</div> : <span className="text-slate-400">None</span> },
            { h: 'Status', r: (v) => <Badge s={v.isActive ? 'APPROVED' : 'CANCELLED'}>{v.isActive ? 'Active' : 'Inactive'}</Badge> },
            { h: 'Actions', r: (v) => <div className="flex flex-wrap gap-1"><button className="btn-ghost btn-sm" onClick={() => setAssign({ v, eventId: events.data?.[0]?.id })}>Assign event</button><button className="btn-ghost btn-sm" onClick={() => setPw({ id: v.id, password: '' })}>Reset password</button><button className="btn-ghost btn-sm" onClick={() => toggle(v)}>{v.isActive ? 'Deactivate' : 'Activate'}</button></div> },
          ]} />
      </Async>
      <Modal open={!!form} onClose={() => setForm(null)} title="New volunteer">
        {form && <form className="space-y-3" onSubmit={create}>
          <Field label="Name"><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Email"><input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Temporary password" hint="At least 8 characters."><input className="input" type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          <fieldset><legend className="mb-1 text-sm font-medium">Assign to events</legend>{events.data?.map((e) => <label key={e.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.eventIds.includes(e.id)} onChange={(ev) => setForm({ ...form, eventIds: ev.target.checked ? [...form.eventIds, e.id] : form.eventIds.filter((x) => x !== e.id) })} />{e.name}</label>)}</fieldset>
          <div className="flex justify-end"><Button type="submit" loading={busy}>Create volunteer</Button></div></form>}
      </Modal>
      <Modal open={!!pw} onClose={() => setPw(null)} title="Reset password">
        {pw && <form className="space-y-3" onSubmit={reset}><Field label="New temporary password"><input className="input" type="password" minLength={8} required value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} /></Field><div className="flex justify-end"><Button type="submit" loading={busy}>Reset password</Button></div></form>}
      </Modal>
      <Modal open={!!assign} onClose={() => setAssign(null)} title={`Assign ${assign?.v.name}`}>
        {assign && <form className="space-y-3" onSubmit={doAssign}><select className="input" value={assign.eventId} onChange={(e) => setAssign({ ...assign, eventId: e.target.value })}>{events.data?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select><div className="flex justify-end"><Button type="submit" loading={busy}>Assign</Button></div></form>}
      </Modal>
    </div>
  );
}
