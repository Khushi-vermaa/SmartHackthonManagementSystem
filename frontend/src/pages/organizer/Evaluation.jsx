import { useState } from 'react';
import { FileDown, Eye, EyeOff } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import useEventPicker from '../../hooks/useEventPicker.js';
import { patch, post } from '../../api/client.js';
import { Async, Badge, Button, Empty, EventSelect, Field, Modal, Table, useAction } from '../../components/ui.jsx';

export default function Evaluation() {
  const { events, eventId, setEventId } = useEventPicker();
  const teams = useFetch(eventId ? `/events/${eventId}/results` : null, { all: 1 });
  const [picked, setPicked] = useState([]);
  const [form, setForm] = useState(null);
  const [run, busy] = useAction();
  const pdfUrl = `/api/events/${eventId}/evaluation-sheets.pdf${picked.length ? `?teamIds=${picked.join(',')}` : ''}`;
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const edit = (t) => setForm({ teamId: t.id, name: t.teamName, exists: !!t.result, totalScore: t.result?.totalScore ?? '', result: t.result?.result || 'PENDING', judgeRemarks: t.result?.judgeRemarks || '', adminNotes: t.result?.adminNotes || '', showScore: t.result?.showScore ?? true });
  const save = async (e) => {
    e.preventDefault();
    const body = { totalScore: form.totalScore === '' ? null : Number(form.totalScore), result: form.result, judgeRemarks: form.judgeRemarks || null, adminNotes: form.adminNotes || null, showScore: form.showScore };
    const r = await run(() => (form.exists ? patch(`/teams/${form.teamId}/result`, body) : post(`/teams/${form.teamId}/result`, body)), 'Result saved');
    if (r) { setForm(null); teams.reload(); }
  };
  const publish = (t, publish) => run(async () => { await patch(`/teams/${t.id}/result/publish`, { publish }); teams.reload(); }, publish ? 'Result published' : 'Result hidden');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">Judging and results</h1><EventSelect events={events.data} value={eventId} onChange={setEventId} /></div>
      <div className="card flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Printable evaluation sheets</h2><p className="text-sm text-slate-600">One A4 page per approved team with blank score fields for the judges. {picked.length ? `${picked.length} team(s) selected.` : 'Nothing selected, so all approved teams are included.'}</p></div>
        <a className="btn-primary" href={pdfUrl} download><FileDown className="h-4 w-4" />Download PDF</a></div>
      <Async state={teams}>
        <Table rows={teams.data} empty={<Empty title="No approved teams yet" hint="Approve teams first. Only approved teams are judged." />}
          cols={[
            { h: '', r: (t) => <input type="checkbox" checked={picked.includes(t.id)} onChange={() => toggle(t.id)} aria-label={`Select ${t.teamName}`} /> },
            { h: 'Team', r: (t) => <div><b>{t.teamName}</b><div className="text-xs text-slate-500">{t.project?.projectTitle}</div></div> },
            { h: 'Score', r: (t) => t.result?.totalScore ?? '-' }, { h: 'Decision', r: (t) => <Badge s={t.result?.result || 'PENDING'} /> },
            { h: 'Visibility', r: (t) => (t.result?.isPublished ? <Badge s="APPROVED">Published</Badge> : <Badge s="PENDING">Not published</Badge>) },
            { h: 'Actions', r: (t) => <div className="flex gap-1"><button className="btn-ghost btn-sm" onClick={() => edit(t)}>Enter result</button>
              {t.result && (t.result.isPublished ? <button className="btn-ghost btn-sm" onClick={() => publish(t, false)}><EyeOff className="h-3.5 w-3.5" />Hide</button> : <button className="btn-primary btn-sm" onClick={() => publish(t, true)}><Eye className="h-3.5 w-3.5" />Publish</button>)}</div> },
          ]} />
      </Async>
      <Modal open={!!form} onClose={() => setForm(null)} title={`Result: ${form?.name}`}>
        {form && <form className="space-y-3" onSubmit={save}>
          <div className="grid grid-cols-2 gap-3"><Field label="Total score"><input className="input" type="number" step="0.01" min="0" value={form.totalScore} onChange={(e) => setForm({ ...form, totalScore: e.target.value })} /></Field>
            <Field label="Final decision"><select className="input" value={form.result} onChange={(e) => setForm({ ...form, result: e.target.value })}><option value="PENDING">Pending</option><option value="SELECTED">Selected</option><option value="NOT_SELECTED">Not selected</option></select></Field></div>
          <Field label="Judge remarks (private)"><textarea className="input" rows={3} value={form.judgeRemarks} onChange={(e) => setForm({ ...form, judgeRemarks: e.target.value })} /></Field>
          <Field label="Admin notes (private)"><textarea className="input" rows={2} value={form.adminNotes} onChange={(e) => setForm({ ...form, adminNotes: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.showScore} onChange={(e) => setForm({ ...form, showScore: e.target.checked })} />Show the score on the public results page</label>
          <div className="flex justify-end"><Button type="submit" loading={busy}>Save result</Button></div></form>}
      </Modal>
    </div>
  );
}
