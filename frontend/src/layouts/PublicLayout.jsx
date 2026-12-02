import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Menu, X, Zap } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { cx } from '../components/ui.jsx';

const links = [['/', 'Home'], ['/events', 'Events'], ['/#how-it-works', 'How it works'], ['/find-teammates', 'Find teammates'], ['/results', 'Results'], ['/status', 'My registration']];

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const home = user?.role === 'ORGANIZER' ? '/organizer' : '/volunteer';
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-extrabold text-brand-900"><span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white"><Zap className="h-4 w-4" /></span>SmartHack</Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {links.map(([to, label]) => to.includes('#')
              ? <a key={to} href={to} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">{label}</a>
              : <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cx('rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100')}>{label}</NavLink>)}
            {user
              ? <><Link to={home} className="btn-primary ml-2">Dashboard</Link><button className="btn-ghost ml-1" onClick={async () => { await logout(); nav('/'); }}>Log out</button></>
              : <Link to="/login" className="btn-primary ml-2">Staff login</Link>}
          </nav>
          <button className="rounded-lg p-2 md:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>{open ? <X /> : <Menu />}</button>
        </div>
        {open && (
          <nav className="flex flex-col gap-1 border-t border-slate-200 bg-white p-3 md:hidden" onClick={() => setOpen(false)}>
            {links.map(([to, label]) => to.includes('#') ? <a key={to} href={to} className="rounded-lg px-3 py-2 text-sm font-medium">{label}</a> : <Link key={to} to={to} className="rounded-lg px-3 py-2 text-sm font-medium">{label}</Link>)}
            <Link to={user ? home : '/login'} className="btn-primary mt-1">{user ? 'Dashboard' : 'Staff login'}</Link>
          </nav>
        )}
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span className="font-semibold text-slate-700">SmartHack</span>
          <span>Registration, QR check-in and venue management for college hackathons.</span>
        </div>
      </footer>
    </div>
  );
}
