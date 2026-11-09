import { useEffect, useState, useCallback, useRef } from 'react';

export function useHAWebSocket(token, url = 'ws://localhost:8123/api/websocket') {
  const [states, setStates] = useState({});
  const [connected, setConnected] = useState(false);
  const wsRef = useRef(null);
  const idRef = useRef(1);

  const send = useCallback((msg) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      send({ id: idRef.current++, type: 'auth', access_token: token });
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'auth_ok') {
        setConnected(true);
        send({ id: idRef.current++, type: 'subscribe_events', event_type: 'state_changed' });
      }
      if (data.type === 'event' && data.event?.event_type === 'state_changed') {
        const { entity_id, new_state } = data.event.data;
        setStates(prev => ({
          ...prev,
          [entity_id]: { state: new_state?.state, attributes: new_state?.attributes || {} }
        }));
      }
    };

    ws.onclose = () => setConnected(false);
    ws.onerror = () => setConnected(false);
    return () => ws.close();
  }, [token, url, send]);

  const callService = useCallback((domain, service, data = {}, target = {}) => {
    send({ id: idRef.current++, type: 'call_service', domain, service, data, target });
  }, [send]);

  return { states, connected, send, callService };
}   
