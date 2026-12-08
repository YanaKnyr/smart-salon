import { useEffect, useState } from 'react';

export function useApiQuery(load, enabled = true) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const retry = () => setAttempt((value) => value + 1);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function run() {
      try {
        const data = await load(controller.signal);
        if (!controller.signal.aborted) setResult({ load, attempt, data });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ load, attempt, error });
      }
    }
    void run();
    return () => controller.abort();
  }, [load, attempt, enabled]);

  const current = result?.load === load && result.attempt === attempt ? result : null;
  return { data: current?.data, error: current?.error, loading: enabled && !current, retry };
}
