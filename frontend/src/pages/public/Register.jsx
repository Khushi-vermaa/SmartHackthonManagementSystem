import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm, useFieldArray } from 'react-hook-form';
import { z } from 'zod';
import { Plus, Trash2, Upload, CheckCircle2, Copy } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import { post } from '../../api/client.js';
import { zodResolver } from '../../utils/zodResolver.js';
import { Async, Button, ErrorBox, Field, cx, useToast } from '../../components/ui.jsx';

const MAX_MB = 15;
const member = z.object({
  name: z.string().trim().min(2, 'Enter the full name'),
  email: z.string().trim().email('Enter a valid email'),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/, 'Enter a valid phone number'),
  collegeName: z.string().trim().min(2, 'Enter the college name'),
  studentId: z.string().trim().min(2, 'Enter the student ID'),
  skills: z.string().trim().min(2, 'List at least one skill'),
});
const makeSchema = (min, max) => z.object({
  teamName: z.string().trim().min(2, 'Enter a team name').max(80),
  members: z.array(member).min(min, `At least ${min} members are required`).max(max, `At most ${max} members are allowed`),
  projectTitle: z.string().trim().min(3, 'Enter a project title'),
  problemStatement: z.string().trim().min(20, 'Write at least 20 characters'),
  proposedSolution: z.string().trim().min(20, 'Write at least 20 characters'),
  consent: z.boolean().refine((v) => v === true, 'You must accept to submit'),
}).superRefine((d, ctx) => {
  const seen = new Set();
  d.members.forEach((m, i) => {
    const e = m.email.toLowerCase();
    if (seen.has(e)) ctx.addIssue({ code: 'custom', path: ['members', i, 'email'], message: 'Duplicate email in this team' });
    seen.add(e);
  });
});
const blank = { name: '', email: '', phone: '', collegeName: '', studentId: '', skills: '' };
const STEPS = ['Team and leader', 'Team members', 'Project', 'Review'];

function MemberFields({ i, register, errors, onRemove, label }) {
  const e = errors?.members?.[i] || {};
  const f = (k, l, props = {}) => <Field label={l} error={e[k]?.message}><input className={cx('input', e[k] && 'input-error')} {...register(`members.${i}.${k}`)} {...props} /></Field>;
  return (
    <fieldset className="card space-y-3">
      <legend className="flex w-full items-center justify-between px-1 text-sm font-bold">{label}{onRemove && <button type="button" onClick={onRemove} className="text-red-600" aria-label="Remove member"><Trash2 className="h-4 w-4" /></button>}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {f('name', 'Full name')}{f('email', 'Email', { type: 'email' })}{f('phone', 'Phone', { type: 'tel' })}
        <Field label="College" error={e.collegeName?.message}><input list="colleges" className={cx('input', e.collegeName && 'input-error')} {...register(`members.${i}.collegeName`)} /></Field>
        {f('studentId', 'Student ID')}{f('skills', 'Skills (comma separated)')}
      </div>
    </fieldset>
  );
}

export default function Register() {
  const { id } = useParams();
  const toast = useToast();
  const ev = useFetch(`/events/${id}`);
  const colleges = useFetch('/colleges');
  const [step, setStep] = useState(0);
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState('');
  const e = ev.data;
  const schema = useMemo(() => makeSchema(e?.minTeamSize || 1, e?.maxTeamSize || 4), [e]);
  const { register, control, handleSubmit, trigger, getValues, formState: { errors } } = useForm({
    resolver: zodResolver(schema), mode: 'onTouched',
    defaultValues: { teamName: '', members: [{ ...blank }], projectTitle: '', problemStatement: '', proposedSolution: '', consent: false },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'members' });

  const pickFile = (f) => {
    setFileError('');
    if (!f) return setFile(null);
    if (!/\.(pptx?|PPTX?)$/.test(f.name)) { setFile(null); return setFileError('Only .ppt or .pptx files are accepted'); }
    if (f.size > MAX_MB * 1024 * 1024) { setFile(null); return setFileError(`File is larger than ${MAX_MB} MB`); }
    setFile(f);
  };

  const next = async () => {
    let ok = true;
    if (step === 0) ok = await trigger(['teamName', 'members.0.name', 'members.0.email', 'members.0.phone', 'members.0.collegeName', 'members.0.studentId', 'members.0.skills']);
    if (step === 1) {
      if (fields.length < e.minTeamSize) { toast.error(`Add ${e.minTeamSize - fields.length} more member(s). Minimum team size is ${e.minTeamSize}.`); return; }
      ok = await trigger('members');
    }
    if (step === 2) { ok = await trigger(['projectTitle', 'problemStatement', 'proposedSolution']); if (!file) { setFileError('Attach your presentation'); ok = false; } }
    if (ok) setStep(step + 1);
  };

  const submit = handleSubmit(async (v) => {
    setServerError(''); setBusy(true);
    const body = {
      teamName: v.teamName, consent: v.consent,
      members: v.members.map((m, i) => ({ ...m, isLeader: i === 0 })),
      project: { projectTitle: v.projectTitle, problemStatement: v.problemStatement, proposedSolution: v.proposedSolution },
    };
    const fd = new FormData();
    fd.append('data', JSON.stringify(body));
    fd.append('ppt', file);
    try { const r = await post(`/events/${id}/teams`, fd); setDone({ ...r.data, leaderEmail: v.members[0].email }); }
    catch (err) { setServerError(err.userMessage); toast.error(err.userMessage); } finally { setBusy(false); }
  });

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
        <h1 className="mt-3 text-2xl font-extrabold">Team registered</h1>
        <p className="mt-1 text-slate-600">{done.teamName} is now <b>PENDING</b> review. Save this code. You need it, plus your email, to see your status.</p>
        <div className="card mt-5"><div className="text-xs text-slate-500">Registration code</div><div className="text-3xl font-extrabold tracking-wider text-brand-700">{done.registrationCode}</div>
          <button className="btn-ghost btn-sm mt-3" onClick={() => { navigator.clipboard?.writeText(done.registrationCode); toast.success('Code copied'); }}><Copy className="h-4 w-4" />Copy code</button></div>
        <p className="mt-3 text-sm text-slate-600">Use the team leader's email ({done.leaderEmail}) to check status.</p>
        <Link to="/status" className="btn-primary mt-5">Check registration status</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Async state={ev}>
        {e && !e.registrationOpen ? <ErrorBox message="Registration for this event is closed." /> : e && (
          <>
            <h1 className="text-2xl font-extrabold">Register a team for {e.name}</h1>
            <p className="text-sm text-slate-600">Teams of {e.minTeamSize} to {e.maxTeamSize}. The team leader fills this in for everyone.</p>
            <ol className="mt-5 flex gap-2" aria-label="Progress">{STEPS.map((s, i) => <li key={s} className={cx('flex-1 rounded-lg px-2 py-1.5 text-center text-xs font-semibold', i === step ? 'bg-brand-600 text-white' : i < step ? 'bg-brand-100 text-brand-700' : 'bg-slate-200 text-slate-500')}>{s}</li>)}</ol>
            <datalist id="colleges">{colleges.data?.map((c) => <option key={c.id} value={c.name} />)}</datalist>
            <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
              {step === 0 && <>
                <div className="card"><Field label="Team name" error={errors.teamName?.message}><input className={cx('input', errors.teamName && 'input-error')} {...register('teamName')} /></Field></div>
                <MemberFields i={0} register={register} errors={errors} label="Team leader (you)" />
              </>}
              {step === 1 && <>
                {errors.members?.message && <ErrorBox message={errors.members.message} />}
                {fields.slice(1).map((f, idx) => <MemberFields key={f.id} i={idx + 1} register={register} errors={errors} label={`Member ${idx + 2}`} onRemove={() => remove(idx + 1)} />)}
                {fields.length < e.maxTeamSize
                  ? <button type="button" className="btn-ghost" onClick={() => append({ ...blank })}><Plus className="h-4 w-4" />Add member ({fields.length}/{e.maxTeamSize})</button>
                  : <p className="text-sm text-slate-500">Maximum team size reached.</p>}
              </>}
              {step === 2 && <div className="card space-y-3">
                <Field label="Project title" error={errors.projectTitle?.message}><input className="input" {...register('projectTitle')} /></Field>
                <Field label="Problem statement" error={errors.problemStatement?.message}><textarea rows={3} className="input" {...register('problemStatement')} /></Field>
                <Field label="Proposed solution" error={errors.proposedSolution?.message}><textarea rows={4} className="input" {...register('proposedSolution')} /></Field>
                <Field label="Presentation (.ppt or .pptx, max 15 MB)" error={fileError}>
                  <span className="flex items-center gap-3 rounded-lg border border-dashed border-slate-300 p-3"><Upload className="h-5 w-5 text-slate-400" />
                    <input type="file" accept=".ppt,.pptx" onChange={(ev) => pickFile(ev.target.files[0])} className="text-sm" />
                  </span>
                  {file && <span className="mt-1 block text-xs text-emerald-700">{file.name} ({(file.size / 1048576).toFixed(1)} MB)</span>}
                </Field>
              </div>}
              {step === 3 && (() => { const v = getValues(); return (
                <div className="space-y-4">
                  <div className="card"><h2 className="font-bold">{v.teamName}</h2><p className="text-sm text-slate-600">{v.projectTitle}</p><p className="mt-1 text-xs text-slate-500">File: {file?.name}</p></div>
                  <div className="card"><h2 className="font-bold">Members ({v.members.length})</h2><ul className="mt-2 divide-y divide-slate-100 text-sm">{v.members.map((m, i) => <li key={i} className="py-2"><b>{m.name}</b>{i === 0 && ' (leader)'}<div className="text-slate-500">{m.collegeName} · {m.email}</div></li>)}</ul></div>
                  <Field error={errors.consent?.message}><span className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" {...register('consent')} />I agree to the event rules and the privacy notice, and I have the consent of every team member to share their details.</span></Field>
                  {serverError && <ErrorBox message={serverError} />}
                </div>); })()}
              <div className="flex justify-between pt-2">
                <button type="button" className="btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
                {step < 3 ? <button type="button" className="btn-primary" onClick={next}>Continue</button> : <Button type="submit" loading={busy}>Submit registration</Button>}
              </div>
            </form>
          </>
        )}
      </Async>
    </div>
  );
}
