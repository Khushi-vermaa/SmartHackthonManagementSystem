import { useState } from 'react';
import { Plus } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import useEventPicker from '../../hooks/useEventPicker.js';
import { patch, post } from '../../api/client.js';
import { Async, Badge, Button, Empty, EventSelect, Field, Modal, cx, useAction } from '../../components/ui.jsx';

const TONE = { AVAILABLE: 'border-emerald-300 bg-emerald-50', OCCUPIED: 'border-blue-300 bg-blue-50', INACTIVE: 'border-slate-300 bg-slate-100 opacity-70' };

export default function Rooms() {
  const { events, eventId, setEventId } = useEventPicker();
  const rooms = useFetch(eventId ? `/events/${eventId}/rooms` : null);
  const [form, setForm] = useState(null);
  const [cell, setCell] = useState(null);
  const [run, busy] = useAction();

  const addRoom = async (e) => { e.preventDefault(); const r = await run(() => post(`/events/${eventId}/rooms`, { ...form, workstationCount: Number(form.workstationCount) }), 'Room created'); if (r) { setForm(null); rooms.reload(); } };
  const addSeats = (room) => run(async () => { await post(`/rooms/${room.id}/workstations`, { count: 1 }); rooms.reload(); }, 'Workstation added');
  const setStatus = async (ws, status) => { const r = await run(() => patch(`/workstations/${ws.id}`, { status }), `Workstation marked ${status}`); if (r) { setCell(null); rooms.reload(); } };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">Rooms and workstations</h1>
        <div className="flex gap-2"><EventSelect events={events.data} value={eventId} onChange={setEventId} /><button className="btn-primary" disabled={!eventId} onClick={() => setForm({ roomNumber: '', location: '', workstationCount: 10 })}><Plus className="h-4 w-4" />Add room</button></div></div>
      <div className="flex flex-wrap gap-2 text-xs"><Badge s="AVAILABLE" /><Badge s="OCCUPIED" /><Badge s="INACTIVE" /></div>
      <Async state={rooms}>
        {rooms.data?.length ? rooms.data.map((room) => (
          <section key={room.id} className="card">
            <div className="mb-3 flex items-center justify-between"><div><h2 className="font-bold">Room {room.roomNumber}</h2><p className="text-xs text-slate-500">{room.location || 'No location set'} · {room.workstations.length} workstations</p></div><button className="btn-ghost btn-sm" onClick={() => addSeats(room)}>Add workstation</button></div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
              {room.workstations.map((w) => (
                <button key={w.id} onClick={() => setCell(w)} className={cx('rounded-lg border p-2 text-left text-xs', TONE[w.status])} aria-label={`Workstation ${w.workstationNumber}, ${w.status}`}>
                  <div className="font-bold">#{w.workstationNumber}</div><div className="truncate text-slate-600">{w.allocation?.team.teamName || w.status.toLowerCase()}</div></button>))}
            </div>
          </section>)) : <Empty title="No rooms for this event" hint="Add a room with its workstations so approved teams can be seated." />}
      </Async>

      <Modal open={!!form} onClose={() => setForm(null)} title="Add room">
        {form && <form className="space-y-3" onSubmit={addRoom}>
          <Field label="Room number"><input className="input" required value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} /></Field>
          <Field label="Location"><input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
          <Field label="Number of workstations"><input className="input" type="number" min={0} max={200} value={form.workstationCount} onChange={(e) => setForm({ ...form, workstationCount: e.target.value })} /></Field>
          <div className="flex justify-end"><Button type="submit" loading={busy}>Create room</Button></div></form>}
      </Modal>
      <Modal open={!!cell} onClose={() => setCell(null)} title={`Workstation #${cell?.workstationNumber}`}>
        {cell && <div className="space-y-3 text-sm"><p>Status: <Badge s={cell.status} /></p>
          {cell.allocation && <p>Occupied by <b>{cell.allocation.team.teamName}</b> ({cell.allocation.team.registrationCode}). To free it, move the team from the Teams page.</p>}
          {cell.status === 'AVAILABLE' && <Button className="btn-ghost" loading={busy} onClick={() => setStatus(cell, 'INACTIVE')}>Mark inactive (broken or unused)</Button>}
          {cell.status === 'INACTIVE' && <Button loading={busy} onClick={() => setStatus(cell, 'AVAILABLE')}>Mark available</Button>}</div>}
      </Modal>
    </div>
  );
}
