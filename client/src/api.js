const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export async function api(path, { method = 'GET', body, token } = {}) {
  const r = await fetch(`${API_BASE}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(d.error || 'Something went wrong. Try again.');
    err.status = r.status;
    err.errors = d.errors || null;
    throw err;
  }
  return d;
}

export function subscribeEvents(token, { onStatus, onEvent }) {
  if (!token || typeof EventSource === 'undefined') return () => {};

  const url = `${API_BASE}/api/events?token=${encodeURIComponent(token)}`;
  const es = new EventSource(url);
  onStatus?.('connecting');

  const handleOpen = () => onStatus?.('live');
  const handleError = () => onStatus?.(es.readyState === EventSource.CLOSED ? 'offline' : 'reconnecting');

  es.addEventListener('connected', handleOpen);
  es.onopen = handleOpen;
  es.onerror = handleError;

  const eventNames = [
    'position:created',
    'position:updated',
    'position:status',
    'application:created',
  ];

  const listeners = eventNames.map((name) => {
    const fn = (e) => {
      try {
        onEvent?.(name, JSON.parse(e.data));
      } catch {
        onEvent?.(name, {});
      }
    };
    es.addEventListener(name, fn);
    return [name, fn];
  });

  return () => {
    es.removeEventListener('connected', handleOpen);
    for (const [name, fn] of listeners) es.removeEventListener(name, fn);
    es.close();
  };
}
