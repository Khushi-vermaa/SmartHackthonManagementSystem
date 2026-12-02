import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.jsx';
import { Button, Field } from '../../components/ui.jsx';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const from = useLocation().state?.from;
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const u = await login(form.email, form.password);
      nav(from || (u.role === 'ORGANIZER' ? '/organizer' : '/volunteer'), { replace: true });
    } catch (err) { setError(err.userMessage); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto grid max-w-md gap-6 px-4 py-14">
      <div><h1 className="text-2xl font-extrabold">Staff login</h1><p className="mt-1 text-sm text-slate-600">For organizers and volunteers. Participants do not need an account. Use <a className="font-semibold text-brand-600" href="/status">My registration</a> instead.</p></div>
      <form onSubmit={submit} className="card space-y-4">
        {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <Field label="Email"><input className="input" type="email" required autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Password"><input className="input" type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <Button type="submit" loading={busy} className="btn-primary w-full">Log in</Button>
      </form>
    </div>
  );
}
