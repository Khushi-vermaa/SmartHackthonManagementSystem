import { Routes, Route, Navigate } from 'react-router-dom';
import PublicLayout from './layouts/PublicLayout.jsx';
import DashLayout from './layouts/DashLayout.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import Landing from './pages/public/Landing.jsx';
import Events from './pages/public/Events.jsx';
import EventDetail from './pages/public/EventDetail.jsx';
import Register from './pages/public/Register.jsx';
import Status from './pages/public/Status.jsx';
import FindTeammates from './pages/public/FindTeammates.jsx';
import Results from './pages/public/Results.jsx';
import Login from './pages/public/Login.jsx';
import Overview from './pages/organizer/Overview.jsx';
import EventsAdmin from './pages/organizer/EventsAdmin.jsx';
import TeamsAdmin from './pages/organizer/TeamsAdmin.jsx';
import Rooms from './pages/organizer/Rooms.jsx';
import Volunteers from './pages/organizer/Volunteers.jsx';
import CheckIns from './pages/organizer/CheckIns.jsx';
import Evaluation from './pages/organizer/Evaluation.jsx';
import Requests from './pages/organizer/Requests.jsx';
import Scanner from './pages/volunteer/Scanner.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/events" element={<Events />} />
        <Route path="/events/:id" element={<EventDetail />} />
        <Route path="/events/:id/register" element={<Register />} />
        <Route path="/status" element={<Status />} />
        <Route path="/find-teammates" element={<FindTeammates />} />
        <Route path="/results" element={<Results />} />
        <Route path="/login" element={<Login />} />
      </Route>
      <Route element={<ProtectedRoute roles={['ORGANIZER']} />}>
        <Route element={<DashLayout />}>
          <Route path="/organizer" element={<Overview />} />
          <Route path="/organizer/events" element={<EventsAdmin />} />
          <Route path="/organizer/teams" element={<TeamsAdmin />} />
          <Route path="/organizer/rooms" element={<Rooms />} />
          <Route path="/organizer/volunteers" element={<Volunteers />} />
          <Route path="/organizer/check-ins" element={<CheckIns />} />
          <Route path="/organizer/evaluation" element={<Evaluation />} />
          <Route path="/organizer/requests" element={<Requests />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute roles={['VOLUNTEER', 'ORGANIZER']} />}>
        <Route element={<DashLayout />}><Route path="/volunteer" element={<Scanner />} /></Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
