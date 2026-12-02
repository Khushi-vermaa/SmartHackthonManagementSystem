import { Link, useParams } from 'react-router-dom';
import useFetch from '../../hooks/useFetch.js';
import { Async, Badge } from '../../components/ui.jsx';
import { fmtDate, fmtDateTime } from '../../utils/format.js';

export default function EventDetail() {
  const { id } = useParams();
  const ev = useFetch(`/events/${id}`);
  const e = ev.data;
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Async state={ev}>
        {e && (
          <>
            <div className="flex flex-wrap items-center gap-3"><h1 className="text-3xl font-extrabold">{e.name}</h1><Badge s={e.status} /></div>
            <p className="mt-1 text-slate-600">Hosted by {e.hostCollege.name} at {e.venue}</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="card"><div className="text-xs text-slate-500">Starts</div><div className="font-bold">{fmtDate(e.startDate)}</div></div>
              <div className="card"><div className="text-xs text-slate-500">Ends</div><div className="font-bold">{fmtDate(e.endDate)}</div></div>
              <div className="card"><div className="text-xs text-slate-500">Register by</div><div className="font-bold">{fmtDateTime(e.registrationDeadline)}</div></div>
            </div>
            <div className="card mt-4"><h2 className="font-bold">About</h2><p className="mt-2 whitespace-pre-line text-sm text-slate-700">{e.description}</p></div>
            <div className="card mt-4"><h2 className="font-bold">Participation rules</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                <li>Teams of {e.minTeamSize} to {e.maxTeamSize} students. Members may come from different colleges.</li>
                <li>One team leader registers everyone and uploads a .ppt or .pptx presentation.</li>
                <li>Registrations are reviewed by the organizers. You will see the decision on your status page.</li>
              </ul>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              {e.registrationOpen ? <Link to={`/events/${e.id}/register`} className="btn-primary">Register team</Link> : <button className="btn-primary" disabled>Registration closed</button>}
              <Link to={`/find-teammates?event=${e.id}`} className="btn-ghost">Find teammates</Link>
            </div>
          </>
        )}
      </Async>
    </div>
  );
}
