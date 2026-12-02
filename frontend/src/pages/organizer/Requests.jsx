import { useState } from 'react';
import useFetch from '../../hooks/useFetch.js';
import useEventPicker from '../../hooks/useEventPicker.js';
import { patch } from '../../api/client.js';
import { Async, Badge, Button, EventSelect, Modal, Table, useAction } from '../../components/ui.jsx';

export default function Requests() {
  const { events, eventId, setEventId } = useEventPicker();
  const joins = useFetch(eventId ? `/events/${eventId}/join-requests` : null);
  const solo = useFetch(eventId ? `/events/${eventId}/individual-requests` : null);
  const teams = useFetch(eventId ? '/teams' : null, { eventId, pageSize: 100 });
  const [match, setMatch] = useState(null);
  const [run, busy] = useAction();

  const decide = (j, status) => run(async () => { await patch(`/join-requests/${j.id}`, { status }); joins.reload(); teams.reload(); }, status === 'ACCEPTED' ? 'Member added to the team' : 'Request updated');
  const doMatch = async (status, teamId) => { const r = await run(() => patch(`/individual-requests/${match.id}`, { status, teamId: teamId ? Number(teamId) : undefined }), 'Request updated'); if (r) { setMatch(null); solo.reload(); } };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">Teammate requests</h1><EventSelect events={events.data} value={eventId} onChange={setEventId} /></div>
      <section><h2 className="mb-2 font-bold">Requests to join a team</h2>
        <Async state={joins}><Table rows={joins.data} empty={<p className="text-sm text-slate-500">No join requests.</p>} cols={[
          { h: 'Applicant', r: (j) => <div><b>{j.applicantName}</b><div className="text-xs text-slate-500">{j.college.name} · {j.applicantEmail}</div></div> },
          { h: 'Wants to join', r: (j) => j.team.teamName }, { h: 'Role / skills', r: (j) => `${j.preferredRole} · ${j.skills}` }, { h: 'Status', r: (j) => <Badge s={j.status} /> },
          { h: '', r: (j) => j.status === 'PENDING' && <div className="flex gap-1"><Button className="btn-primary btn-sm" onClick={() => decide(j, 'ACCEPTED')}>Accept</Button><Button className="btn-ghost btn-sm" onClick={() => decide(j, 'REJECTED')}>Reject</Button></div> }]} /></Async></section>
      <section><h2 className="mb-2 font-bold">Individual participants</h2>
        <Async state={solo}><Table rows={solo.data} empty={<p className="text-sm text-slate-500">No individual requests.</p>} cols={[
          { h: 'Student', r: (s) => <div><b>{s.applicantName}</b><div className="text-xs text-slate-500">{s.college.name} · {s.applicantEmail}</div></div> },
          { h: 'Role / skills', r: (s) => `${s.preferredRole} · ${s.skills}` }, { h: 'Status', r: (s) => <Badge s={s.status} /> },
          { h: '', r: (s) => s.status === 'PENDING' && <button className="btn-ghost btn-sm" onClick={() => setMatch(s)}>Match</button> }]} /></Async></section>
      <Modal open={!!match} onClose={() => setMatch(null)} title={`Match ${match?.applicantName}`}>
        {match && <MatchForm teams={teams.data || []} busy={busy} onMatch={doMatch} />}
      </Modal>
    </div>
  );
}

function MatchForm({ teams, onMatch, busy }) {
  const [teamId, setTeamId] = useState('');
  return (
    <div className="space-y-3 text-sm">
      <p className="text-slate-600">Place the student in a team (the size limit is checked), or just mark them as matched if you arranged it offline.</p>
      <select className="input" value={teamId} onChange={(e) => setTeamId(e.target.value)}><option value="">Choose a team</option>{teams.filter((t) => t.registrationStatus !== 'REJECTED' && t.members.length < 99).map((t) => <option key={t.id} value={t.id}>{t.teamName} ({t.members.length} members)</option>)}</select>
      <div className="flex justify-end gap-2"><Button className="btn-ghost" loading={busy} onClick={() => onMatch('CANCELLED')}>Cancel request</Button><Button loading={busy} onClick={() => onMatch('MATCHED', teamId)}>{teamId ? 'Add to team' : 'Mark matched'}</Button></div>
    </div>
  );
}
