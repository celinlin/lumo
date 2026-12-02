import { useCallback, useEffect, useRef, useState } from 'react';

/** Data loader with loading / error / data states and a reload() — every screen uses it. */
export function useAsync<T>(fn: () => Promise<T>, deps: any[] = [], opts: { pollMs?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);
  const run = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const d = await fn();
      if (alive.current) { setData(d); setError(null); }
    } catch (e) {
      if (alive.current) setError(e as Error);
    } finally {
      if (alive.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    alive.current = true;
    run();
    let t: any;
    if (opts.pollMs) t = setInterval(() => run(true), opts.pollMs);
    return () => { alive.current = false; if (t) clearInterval(t); };
  }, [run, opts.pollMs]);
  return { data, error, loading, reload: run, setData };
}
