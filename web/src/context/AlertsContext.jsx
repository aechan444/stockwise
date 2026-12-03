import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

const AlertsContext = createContext(null);
const POLL_MS = 60_000;

/** Keeps the low-stock list fresh for the sidebar badge and alert toasts. */
export function AlertsProvider({ children }) {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [counts, setCounts] = useState({ total: 0, low: 0, out: 0 });
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const d = await api('/alerts');
      setAlerts(d.data);
      setCounts(d.counts);
      setLoaded(true);
    } catch {
      // The badge simply keeps its last value if a poll fails.
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setLoaded(false);
      return;
    }
    refresh();
    const id = setInterval(refresh, POLL_MS);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, refresh]);

  const value = useMemo(() => ({ alerts, counts, loaded, refresh }), [alerts, counts, loaded, refresh]);
  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>;
}

export const useAlerts = () => useContext(AlertsContext);
