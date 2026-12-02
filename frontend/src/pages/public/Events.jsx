import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import { Async, Badge, Empty } from '../../components/ui.jsx';
import { fmtDate } from '../../utils/format.js';

export function EventCard({ e }) {
  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2"><h3 className="font-bold leading-snug">{e.name}</h3><Badge s={e.status} /></div>
      <p className="text-sm text-slate-600">Hosted by {e.hostCollege.name}</p>
      <ul className="space-y-1 text-sm text-slate-600">
        <li className="flex items-center gap-2"><CalendarDays className="h-4 w-4" />{fmtDate(e.startDate)} to {fmtDate(e.endDate)}</li>
        <li className="flex items-center gap-2"><MapPin className="h-4 w-4" />{e.venue}</li>
        <li className="flex items-center gap-2"><Users className="h-4 w-4" />Teams of {e.minTeamSize} to {e.maxTeamSize}</li>
      </ul>
      <p className="text-xs text-slate-500">{e.registrationOpen ? `Register by ${fmtDate(e.registrationDeadline)}` : 'Registration closed'}</p>
      <div className="mt-auto flex gap-2">
        <Link to={`/events/${e.id}`} className="btn-ghost flex-1">Details</Link>
        {e.registrationOpen ? <Link to={`/events/${e.id}/register`} className="btn-primary flex-1">Register team</Link> : <button className="btn-primary flex-1" disabled>Closed</button>}
      </div>
    </div>
  );
}

export default function Events() {
  const [f, setF] = useState({ q: '', status: '', college: '', from: '' });
  const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  const events = useFetch('/events', params);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-extrabold">Hackathons</h1>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input className="input" placeholder="Search by event name" value={f.q} onChange={set('q')} aria-label="Search events" />
        <input className="input" placeholder="Host college" value={f.college} onChange={set('college')} aria-label="Host college" />
        <select className="input" value={f.status} onChange={set('status')} aria-label="Status"><option value="">All statuses</option><option value="OPEN">Open</option><option value="CLOSED">Closed</option><option value="COMPLETED">Completed</option></select>
        <input className="input" type="date" value={f.from} onChange={set('from')} aria-label="Starting on or after" />
      </div>
      <div className="mt-6">
        <Async state={events} rows={3}>
          {events.data?.length ? <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{events.data.map((e) => <EventCard key={e.id} e={e} />)}</div> : <Empty title="No events match" hint="Try clearing a filter." />}
        </Async>
      </div>
    </div>
  );
}
