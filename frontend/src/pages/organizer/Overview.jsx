import { useState } from 'react';
import { CalendarDays, DoorOpen, Hourglass, CheckCheck, XCircle, Users, QrCode, Armchair, Utensils, Wifi, Trophy, Monitor } from 'lucide-react';
import useFetch from '../../hooks/useFetch.js';
import { Async, StatCard } from '../../components/ui.jsx';

export default function Overview() {
  const events = useFetch('/events');
  const [eventId, setEventId] = useState('');
  const stats = useFetch('/dashboard/organizer', eventId ? { eventId } : undefined);
  const d = stats.data;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Overview</h1>
        <select className="input max-w-xs" value={eventId} onChange={(e) => setEventId(e.target.value)} aria-label="Filter by event"><option value="">All events</option>{events.data?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
      </div>
      <Async state={stats} rows={6}>
        {d && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label="Events" value={d.totalEvents} icon={CalendarDays} />
          <StatCard label="Open registrations" value={d.openRegistrations} icon={DoorOpen} tone="text-emerald-600" />
          <StatCard label="Pending approvals" value={d.pendingTeams} icon={Hourglass} tone="text-amber-600" />
          <StatCard label="Approved teams" value={d.approvedTeams} icon={CheckCheck} tone="text-emerald-600" />
          <StatCard label="Rejected teams" value={d.rejectedTeams} icon={XCircle} tone="text-red-600" />
          <StatCard label="Registered participants" value={d.totalParticipants} icon={Users} />
          <StatCard label="Teams checked in" value={d.teamsCheckedIn} icon={QrCode} />
          <StatCard label="Workstations available" value={d.workstationsAvailable} icon={Armchair} tone="text-emerald-600" />
          <StatCard label="Workstations occupied" value={d.workstationsOccupied} icon={Monitor} />
          <StatCard label="Food coupons issued" value={d.foodCouponsIssued} icon={Utensils} />
          <StatCard label="Wi-Fi coupons issued" value={d.wifiCouponsIssued} icon={Wifi} />
          <StatCard label="Results awaiting publication" value={d.resultsAwaitingPublication} icon={Trophy} tone="text-amber-600" />
        </div>}
      </Async>
    </div>
  );
}
