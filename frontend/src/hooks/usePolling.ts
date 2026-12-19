import { useCallback, useEffect, useRef, useState } from "react";

/** Polls `fn` every `ms` (default 3s) - this is the real-time update mechanism for queue/monitoring. */
export function usePolling<T>(fn: () => Promise<T>, deps: unknown[] = [], ms = 3000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const ref = useRef(fn);
  ref.current = fn;
  const load = useCallback(async () => {
    try { setData(await ref.current()); setError(null); } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    setLoading(true); load();
    const t = setInterval(load, ms);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, ms]);
  return { data, error, loading, reload: load };
}
