import { useEffect, useState } from 'react';
import useFetch from '../../hooks/useFetch.js';
import { Async, Badge, Empty, EventSelect, Table } from '../../components/ui.jsx';

export default function Results() {
  const events = useFetch('/events');
  const [eventId, setEventId] = useState(null);
  const [q, setQ] = useState('');
  useEffect(() => { if (!eventId && events.data?.length) setEventId((events.data.find((e) => e.status === 'COMPLETED') || events.data[0]).id); }, [events.data, eventId]);
  const res = useFetch(eventId ? `/events/${eventId}/results` : null, q ? { q } : undefined);
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-extrabold">Results</h1>
      <p className="mt-1 text-sm text-slate-600">Only results the organizers have published appear here.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <EventSelect events={events.data} value={eventId} onChange={setEventId} />
        <input className="input max-w-xs" placeholder="Search team name or code" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search results" />
      </div>
      <div className="mt-5">
        <Async state={res}>
          <Table rows={res.data} rowKey="teamName" empty={<Empty title="No published results yet" hint="Results appear after judging is complete." />}
            cols={[{ h: 'Team', r: (r) => <span className="font-semibold">{r.teamName}</span> }, { h: 'Project', r: (r) => r.projectTitle }, { h: 'Result', r: (r) => <Badge s={r.result} /> }, { h: 'Score', r: (r) => r.score ?? '-' }]} />
        </Async>
      </div>
    </div>
  );
}
