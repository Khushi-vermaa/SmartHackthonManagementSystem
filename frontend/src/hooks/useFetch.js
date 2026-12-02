import { useCallback, useEffect, useRef, useState } from 'react';
import { get } from '../api/client.js';

/** Load data from the API. `url` may be null to skip. Returns { data, meta, loading, error, reload }. */
export default function useFetch(url, params) {
  const [state, setState] = useState({ data: null, meta: null, loading: !!url, error: null });
  const key = JSON.stringify([url, params]);
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!url) return setState({ data: null, meta: null, loading: false, error: null });
    const id = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const body = await get(url, params);
      if (id === latest.current) setState({ data: body.data, meta: body.meta || null, loading: false, error: null });
    } catch (e) {
      if (id === latest.current) setState({ data: null, meta: null, loading: false, error: e.userMessage });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
