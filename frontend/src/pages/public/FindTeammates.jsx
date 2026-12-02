import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import useFetch from '../../hooks/useFetch.js';
import { get, post } from '../../api/client.js';
import { Async, Badge, Button, Empty, ErrorBox, EventSelect, Field, Modal, useToast, cx } from '../../components/ui.jsx';

const blank = { applicantName: '', applicantEmail: '', applicantPhone: '', studentId: '', collegeName: '', skills: '', preferredRole: '' };

function ApplicantFields({ form, setForm, errors, colleges }) {
  const f = (k, label, props = {}) => <Field label={label} error={errors?.[k]}><input className={cx('input', errors?.[k] && 'input-error')} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...props} /></Field>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {f('applicantName', 'Full name', { required: true })}{f('applicantEmail', 'Email', { type: 'email', required: true })}
      {f('applicantPhone', 'Phone (optional)', { type: 'tel' })}{f('studentId', 'Student ID', { required: true })}
      <Field label="College" error={errors?.collegeName}><input list="colleges-list" required className="input" value={form.collegeName} onChange={(e) => setForm({ ...form, collegeName: e.target.value })} /></Field>
      {f('preferredRole', 'Preferred role (e.g. frontend)', { required: true })}
      <div className="sm:col-span-2">{f('skills', 'Skills (comma separated)', { required: true })}</div>
      <datalist id="colleges-list">{colleges?.map((c) => <option key={c.id} value={c.name} />)}</datalist>
    </div>
  );
}

export default function FindTeammates() {
  const [sp] = useSearchParams();
  const toast = useToast();
  const events = useFetch('/events', { status: 'OPEN' });
  const colleges = useFetch('/colleges');
  const [eventId, setEventId] = useState(Number(sp.get('event')) || null);
  const [tab, setTab] = useState('teams');
  const [form, setForm] = useState(blank);
  const [target, setTarget] = useState(null);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [mine, setMine] = useState(null);
  useEffect(() => { if (!eventId && events.data?.length) setEventId(events.data[0].id); }, [events.data, eventId]);
  const teams = useFetch(eventId ? `/events/${eventId}/looking-teams` : null);

  const send = async (url, body, okMsg, after) => {
    setBusy(true); setErrors(null);
    try { await post(url, body); toast.success(okMsg); after?.(); }
    catch (e) { setErrors(e.fieldErrors); toast.error(e.userMessage); } finally { setBusy(false); }
  };
  const checkMine = async (e) => { e.preventDefault(); try { setMine((await get(`/events/${eventId}/my-requests`, { email })).data); } catch (err) { toast.error(err.userMessage); } };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl font-extrabold">Find teammates</h1>
      <p className="mt-1 text-sm text-slate-600">Join a team that has room, or register your interest and the organizers will help match you.</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <EventSelect events={events.data} value={eventId} onChange={setEventId} />
        <div role="tablist" className="flex rounded-lg bg-slate-200 p-1 text-sm font-semibold">
          {[['teams', 'Teams looking for members'], ['solo', 'Participate individually'], ['mine', 'My requests']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('rounded-md px-3 py-1.5', tab === k && 'bg-white shadow-sm')}>{l}</button>)}
        </div>
      </div>

      {tab === 'teams' && (
        <div className="mt-6">
          <Async state={teams} rows={3}>
            {teams.data?.length ? <div className="grid gap-4 md:grid-cols-2">{teams.data.map((t) => (
              <div key={t.id} className="card flex flex-col gap-2"><div className="flex items-start justify-between"><h3 className="font-bold">{t.teamName}</h3><Badge s="OPEN">{t.spotsLeft} spot{t.spotsLeft > 1 ? 's' : ''} left</Badge></div>
                {t.projectTitle && <p className="text-sm text-slate-600">{t.projectTitle}</p>}
                <p className="text-xs text-slate-500">{t.memberCount} members from {t.colleges.join(', ')}</p>
                <div className="flex flex-wrap gap-1">{t.skills.map((s) => <span key={s} className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700">{s}</span>)}</div>
                <button className="btn-primary mt-auto" onClick={() => { setTarget(t); setForm(blank); setErrors(null); }}>Request to join</button></div>))}</div>
              : <Empty title="No teams are looking for members" hint="You can still register your interest to participate individually." ><button className="btn-primary" onClick={() => setTab('solo')}>Participate individually</button></Empty>}
          </Async>
        </div>
      )}

      {tab === 'solo' && (
        <form className="card mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); send(`/events/${eventId}/individual-requests`, form, 'Interest registered. The organizers will contact you about a team.', () => setForm(blank)); }}>
          <h2 className="font-bold">Register your interest</h2>
          <ApplicantFields form={form} setForm={setForm} errors={errors} colleges={colleges.data} />
          <Button type="submit" loading={busy} disabled={!eventId}>Submit request</Button>
        </form>
      )}

      {tab === 'mine' && (
        <div className="mt-6 space-y-4">
          <form onSubmit={checkMine} className="card flex flex-wrap items-end gap-3"><Field label="Your email" className="flex-1"><input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></Field><Button type="submit">Check requests</Button></form>
          {mine && (<div className="card">
            {!mine.joinRequests.length && !mine.individualRequest && <p className="text-sm text-slate-600">No requests found for this email.</p>}
            <ul className="space-y-2 text-sm">{mine.joinRequests.map((j) => <li key={j.id} className="flex items-center justify-between">Request to join <b>{j.teamName}</b><Badge s={j.status} /></li>)}
              {mine.individualRequest && <li className="flex items-center justify-between">Individual participation request<Badge s={mine.individualRequest.status} /></li>}</ul>
            <p className="mt-3 text-xs text-slate-500">Accepted means the team leader or organizer confirmed you. Your registration code is then your team's code.</p></div>)}
        </div>
      )}

      <Modal open={!!target} onClose={() => setTarget(null)} title={`Join ${target?.teamName}`} wide>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send(`/events/${eventId}/join-requests`, { ...form, teamId: target.id, message }, 'Request sent. The team leader will review it.', () => setTarget(null)); }}>
          <ApplicantFields form={form} setForm={setForm} errors={errors} colleges={colleges.data} />
          <Field label="Message to the team (optional)"><textarea className="input" rows={2} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
          {errors && <ErrorBox message="Please check the highlighted fields." />}
          <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setTarget(null)}>Cancel</button><Button type="submit" loading={busy}>Send request</Button></div>
        </form>
      </Modal>
    </div>
  );
}
