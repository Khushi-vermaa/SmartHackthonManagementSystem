import { useEffect, useState } from 'react';
import useFetch from './useFetch.js';

/** Event dropdown state shared by organizer pages. Defaults to the first event. */
export default function useEventPicker() {
  const events = useFetch('/events');
  const [eventId, setEventId] = useState(null);
  useEffect(() => { if (!eventId && events.data?.length) setEventId(events.data[0].id); }, [events.data, eventId]);
  return { events, eventId, setEventId };
}
