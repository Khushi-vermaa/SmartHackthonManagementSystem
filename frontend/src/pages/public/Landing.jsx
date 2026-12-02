import { Link } from 'react-router-dom';
import { Users, QrCode, MonitorSmartphone, Ticket, FileCheck2, Trophy } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import { Async, Empty } from '../../components/ui.jsx';
import { EventCard } from './Events.jsx';

const features = [
  [Users, 'One leader registers everyone', 'Add every teammate, from any college, in a single guided form with the project PPT attached.'],
  [FileCheck2, 'Review and approval', 'Organizers approve or reject with a reason, and each team sees the decision on its status page.'],
  [MonitorSmartphone, 'Automatic workstations', 'Approval reserves a free seat and shows the team its room and workstation number.'],
  [QrCode, 'QR pass check-in', 'Volunteers scan the team pass at the door. Each team is checked in exactly once.'],
  [Ticket, 'Food and Wi-Fi coupons', 'Every member gets their own unique coupons the moment the team checks in.'],
  [Trophy, 'Paper judging, online results', 'Print evaluation sheets, enter the scores afterwards, and publish results when ready.'],
];
const steps = ['Pick an event and register your team', 'Wait for the organizer to approve it', 'Open your status page for the seat and QR pass', 'Show the QR at the venue desk and collect your coupons'];
const faqs = [
  ['Do I need an account?', 'No. Your registration code and your team leader\'s email are enough to see your status, QR pass and coupons.'],
  ['Can my team include students from other colleges?', 'Yes. Each member enters their own college.'],
  ['I do not have a team. What now?', 'Use Find teammates to ask to join a team that is looking for members, or register your interest to participate individually.'],
  ['What file can I upload?', 'A .ppt or .pptx presentation, up to 15 MB.'],
];

export default function Landing() {
  const stats = useFetch('/public/stats');
  const events = useFetch('/events', { status: 'OPEN' });
  return (
    <>
      <section className="bg-gradient-to-br from-brand-900 via-slate-900 to-slate-900 text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
          <h1 className="max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">Register at your desk. Check in with a scan. Start building.</h1>
          <p className="mt-4 max-w-2xl text-lg text-slate-300">SmartHack replaces registration queues with online team sign-up, organizer approval, automatic seating, QR check-in and coupons for every member.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/events" className="btn-primary bg-white !text-brand-900 hover:!bg-slate-100">Explore hackathons</Link>
            <Link to="/events" className="btn border border-white/40 text-white hover:bg-white/10">Register your team</Link>
            <Link to="/find-teammates" className="btn border border-white/40 text-white hover:bg-white/10">Find teammates</Link>
          </div>
          <dl className="mt-12 grid grid-cols-2 gap-6 sm:grid-cols-4">
            {[['events', 'Events'], ['teams', 'Approved teams'], ['participants', 'Participants'], ['colleges', 'Colleges']].map(([k, l]) => (
              <div key={k}><dt className="text-sm text-slate-400">{l}</dt><dd className="text-3xl font-extrabold">{stats.data?.[k] ?? '-'}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-extrabold">Everything a hackathon desk does, online</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(([Icon, t, d]) => (
            <div key={t} className="card"><Icon className="h-6 w-6 text-brand-600" /><h3 className="mt-3 font-bold">{t}</h3><p className="mt-1 text-sm text-slate-600">{d}</p></div>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-extrabold">How it works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => <li key={s} className="card"><span className="text-sm font-bold text-brand-600">Step {i + 1}</span><p className="mt-1 text-sm">{s}</p></li>)}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="flex items-end justify-between"><h2 className="text-2xl font-extrabold">Upcoming events</h2><Link to="/events" className="text-sm font-semibold text-brand-600">All events</Link></div>
        <div className="mt-6">
          <Async state={events}>
            {events.data?.length ? <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{events.data.slice(0, 3).map((e) => <EventCard key={e.id} e={e} />)}</div> : <Empty title="No open events right now" hint="Check back soon. Organizers publish new hackathons here." />}
          </Async>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-16">
        <h2 className="text-2xl font-extrabold">Questions</h2>
        <div className="mt-4 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {faqs.map(([q, a]) => <details key={q} className="group p-4"><summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-2 text-sm text-slate-600">{a}</p></details>)}
        </div>
      </section>
    </>
  );
}
