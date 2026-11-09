import { useEffect, useState, useCallback, useRef } from 'react';

export function useHAWebSocket(token, url = 'ws://localhost:8123/api/websocket') {
  const [states, setStates] = useState({});
  const [connected, setConnected] = useState(false);
  const idRef = useRef(1);

  const send = useCallback((ws, msg) => {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    const ws = new WebSocket(url);

    ws.onopen = () => {
      if (disposed) return;
      send(ws, { id: idRef.current++, type: 'auth', access_token: token });
    };

    ws.onmessage = (event) => {
      if (disposed) return;
      const data = JSON.parse(event.data);
      if (data.type === 'auth_ok') {
        setConnected(true);
        send(ws, { id: idRef.current++, type: 'subscribe_events', event_type: 'state_changed' });
      }
      if (data.type === 'event' && data.event?.event_type === 'state_changed') {
        const { entity_id, new_state } = data.event.data;
        setStates(prev => ({
          ...prev,
          [entity_id]: { state: new_state?.state, attributes: new_state?.attributes || {} }
        }));
      }
    };

    ws.onclose = () => { if (!disposed) setConnected(false); };
    ws.onerror = () => { if (!disposed) setConnected(false); };

    return () => {
      disposed = true;
      ws.close();
    };
  }, [token, url, send]);

  const callService = useCallback((domain, service, data = {}, target = {}) => {
    // Use the currently open socket (found via the connected state)
    // For now, this is a stub — expand when you need to send commands
  }, []);

  return { states, connected, send, callService };
}   
