const LOCAL_FRONTEND_HOSTS = new Set(['localhost', '127.0.0.1']);
const VITE_PORT_RANGE = { min: 5173, max: 5199 };

function isLocalViteOrigin(origin) {
  try {
    const url = new URL(origin);
    const port = Number(url.port);
    return url.protocol === 'http:'
      && LOCAL_FRONTEND_HOSTS.has(url.hostname)
      && Number.isInteger(port)
      && port >= VITE_PORT_RANGE.min
      && port <= VITE_PORT_RANGE.max;
  } catch {
    return false;
  }
}

export function isAllowedClientOrigin(origin, allowedOrigins, allowLocalDevelopment = false) {
  if (!origin || allowedOrigins.includes(origin)) return true;
  return allowLocalDevelopment && isLocalViteOrigin(origin);
}
