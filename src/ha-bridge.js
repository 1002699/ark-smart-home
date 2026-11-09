import { useCallback, useEffect, useState } from 'react';

const REFRESH_INTERVAL_MS = 5000;

export function useHAConnection() {
  const [states, setStates] = useState({});
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/ha/states', { cache: 'no-store' });
      const result = await response.json();

      if (!response.ok) throw new Error(result.error || 'Home Assistant is unavailable');

      setStates(result.states || {});
      setConnected(true);
      setError('');
    } catch (err) {
      setConnected(false);
      setError(err.message || 'Unable to reach Home Assistant');
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const callService = useCallback(async (domain, service, entityId, data = {}) => {
    const response = await fetch('/api/ha/service', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, service, entity_id: entityId, data }),
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Home Assistant service call failed');

    await refresh();
    return result;
  }, [refresh]);
  const fetchRecommendation = useCallback(async (avgStress, avgHr, mode, brightness) => {
    const response = await fetch('/api/ai/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ avgStress, avgHr, mode, brightness }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'AI unavailable');
    return result.recommendation;
  }, []);   
return { states, connected, error, refresh, callService, fetchRecommendation };   
}   