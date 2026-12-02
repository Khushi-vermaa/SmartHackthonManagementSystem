import { useState } from 'react';
import { Plus } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import { post, patch } from '../../api/client.js';
import { Async, Badge, Button, ConfirmDialog, Empty, Field, Modal, Table, useAction } from '../../components/ui.jsx';
import { fmtDate, toInputDateTime } from '../../utils/format.js';

const blank = { hostCollegeId: '', name: '', description: '', venue: '', startDate: '', endDate: '', registrationDeadline: '', minTeamSize: 1, maxTeamSize: 4 };

export default function EventsAdmin() {
  const events = useFetch('/events');
  const colleges = useFetch('/colleges');
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [confirm, setConfirm] = useState(null);
  const [run, busy] = useAction();
  const [collegeForm, setCollegeForm] = useState(null);

  const openEdit = (e) => { setErrors({}); setForm(e ? { ...e, startDate: toInputDateTime(e.startDate), endDate: toInputDateTime(e.endDate), registrationDeadline: toInputDateTime(e.registrationDeadline) } : { ...blank, hostCollegeId: colleges.data?.[0]?.id || '' }); };
  const save = async (ev) => {
    ev.preventDefault(); setErrors({});
    const body = { ...form, hostCollegeId: Number(form.hostCollegeId), startDate: new Date(form.startDate), endDate: new Date(form.endDate), registrationDeadline: new Date(form.registrationDeadline) };
    delete body.id; delete body.status; delete body.hostCollege; delete body._count; delete body.registrationOpen; delete body.createdAt; delete body.updatedAt;
    const r = await run(async () => { try { return form.id ? await patch(`/events/${form.id}`, body) : await post('/events', body); } catch (e) { setErrors(e.fieldErrors || {}); throw e; } }, 'Event saved');
    if (r) { setForm(null); events.reload(); }
  };
  const setStatus = async (e, status) => { const r = await run(() => patch(`/events/${e.id}/status`, { status }), `Event is now ${status}`); setConfirm(null); if (r) events.reload(); };
  const field = (k, label, props = {}) => <Field label={label} error={errors[k]}><input className="input" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required {...props} /></Field>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-extrabold">Events</h1>
        <div className="flex gap-2"><button className="btn-ghost" onClick={() => setCollegeForm({ name: '', code: '', city: '' })}>Add college</button><button className="btn-primary" onClick={() => openEdit(null)}><Plus className="h-4 w-4" />New event</button></div></div>
      <Async state={events}>
        <Table rows={events.data} empty={<Empty title="No events yet" hint="Create your first hackathon to open registration." />}
          cols={[
            { h: 'Event', r: (e) => <div><div className="font-semibold">{e.name}</div><div className="text-xs text-slate-500">{e.hostCollege.name} · {e.venue}</div></div> },
            { h: 'Dates', r: (e) => `${fmtDate(e.startDate)} to ${fmtDate(e.endDate)}` },
            { h: 'Deadline', r: (e) => fmtDate(e.registrationDeadline) },
            { h: 'Team size', r: (e) => `${e.minTeamSize}-${e.maxTeamSize}` },
            { h: 'Teams', r: (e) => e._count.teams }, { h: 'Status', r: (e) => <Badge s={e.status} /> },
            { h: 'Actions', r: (e) => (
              <div className="flex flex-wrap gap-1">
                <button className="btn-ghost btn-sm" onClick={() => openEdit(e)}>Edit</button>
                {e.status === 'DRAFT' && <button className="btn-primary btn-sm" onClick={() => setConfirm({ e, status: 'OPEN' })}>Open</button>}
                {e.status === 'OPEN' && <button className="btn-ghost btn-sm" onClick={() => setConfirm({ e, status: 'CLOSED' })}>Close</button>}
                {e.status === 'CLOSED' && <button className="btn-ghost btn-sm" onClick={() => setConfirm({ e, status: 'OPEN' })}>Reopen</button>}
                {['OPEN', 'CLOSED'].includes(e.status) && <button className="btn-ghost btn-sm" onClick={() => setConfirm({ e, status: 'COMPLETED' })}>Complete</button>}
              </div>) },
          ]} />
      </Async>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit event' : 'New event'} wide>
        {form && <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">{field('name', 'Event name')}</div>
          <Field label="Host college" error={errors.hostCollegeId}><select className="input" required value={form.hostCollegeId} onChange={(e) => setForm({ ...form, hostCollegeId: e.target.value })}><option value="">Select</option>{colleges.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          {field('venue', 'Venue')}
          {field('startDate', 'Starts', { type: 'datetime-local' })}{field('endDate', 'Ends', { type: 'datetime-local' })}
          {field('registrationDeadline', 'Registration deadline', { type: 'datetime-local' })}
          <div className="grid grid-cols-2 gap-3">{field('minTeamSize', 'Min team size', { type: 'number', min: 1, max: 20 })}{field('maxTeamSize', 'Max team size', { type: 'number', min: 1, max: 20 })}</div>
          <div className="sm:col-span-2"><Field label="Description" error={errors.description}><textarea className="input" rows={4} required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field></div>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><Button type="submit" loading={busy}>Save event</Button></div>
        </form>}
      </Modal>

      <Modal open={!!collegeForm} onClose={() => setCollegeForm(null)} title="Add college">
        {collegeForm && <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const r = await run(() => post('/colleges', collegeForm), 'College added'); if (r) { setCollegeForm(null); colleges.reload(); } }}>
          <Field label="Name"><input className="input" required value={collegeForm.name} onChange={(e) => setCollegeForm({ ...collegeForm, name: e.target.value })} /></Field>
          <Field label="Short code"><input className="input" required value={collegeForm.code} onChange={(e) => setCollegeForm({ ...collegeForm, code: e.target.value })} /></Field>
          <Field label="City"><input className="input" value={collegeForm.city} onChange={(e) => setCollegeForm({ ...collegeForm, city: e.target.value })} /></Field>
          <div className="flex justify-end"><Button type="submit" loading={busy}>Save college</Button></div></form>}
      </Modal>

      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} title={`Mark event as ${confirm?.status}?`} confirmLabel="Yes, continue"
        message={confirm?.status === 'CLOSED' ? 'Teams will no longer be able to register.' : confirm?.status === 'COMPLETED' ? 'The event will be marked as finished and check-in will stop.' : 'Registration will become visible and open to participants.'}
        onConfirm={() => setStatus(confirm.e, confirm.status)} />
    </div>
  );
}
