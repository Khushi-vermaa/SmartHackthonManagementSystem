import { useState } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import { LayoutDashboard, CalendarDays, Users, DoorOpen, UserCog, QrCode, ClipboardCheck, Handshake, Menu, X, LogOut, Zap, ScanLine } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { cx } from '../components/ui.jsx';

const ORGANIZER = [
  ['/organizer', 'Overview', LayoutDashboard, true], ['/organizer/events', 'Events', CalendarDays], ['/organizer/teams', 'Teams', Users],
  ['/organizer/rooms', 'Rooms & seats', DoorOpen], ['/organizer/volunteers', 'Volunteers', UserCog], ['/organizer/check-ins', 'Check-ins & coupons', QrCode],
  ['/organizer/evaluation', 'Judging & results', ClipboardCheck], ['/organizer/requests', 'Teammate requests', Handshake],
];
const VOLUNTEER = [['/volunteer', 'Scanner', ScanLine, true]];

export default function DashLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const items = user.role === 'ORGANIZER' ? ORGANIZER : VOLUNTEER;
  const menu = (
    <nav className="flex flex-col gap-1 p-3" aria-label="Dashboard">
      {items.map(([to, label, Icon, end]) => (
        <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)} className={({ isActive }) => cx('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium', isActive ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-white/10')}>
          <Icon className="h-4 w-4" />{label}
        </NavLink>
      ))}
    </nav>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-60 shrink-0 bg-slate-900 lg:block">
        <Link to="/" className="flex items-center gap-2 p-4 text-lg font-extrabold text-white"><Zap className="h-5 w-5 text-brand-500" />SmartHack</Link>
        {menu}
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-slate-900/50" />
          <aside className="relative h-full w-64 bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <button className="absolute right-3 top-3 text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X /></button>
            <div className="p-4 text-lg font-extrabold text-white">SmartHack</div>{menu}
          </aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
          <button className="rounded-lg p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu /></button>
          <span className="hidden text-sm text-slate-500 lg:block">{user.role === 'ORGANIZER' ? 'Organizer console' : 'Volunteer desk'}</span>
          <div className="flex items-center gap-3">
            <div className="text-right leading-tight"><div className="text-sm font-semibold">{user.name}</div><div className="text-xs text-slate-500">{user.email}</div></div>
            <button className="btn-ghost btn-sm" onClick={async () => { await logout(); nav('/login'); }}><LogOut className="h-4 w-4" />Log out</button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
