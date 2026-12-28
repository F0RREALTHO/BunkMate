const PRODUCTION_API = 'https://bunkmate-api.onrender.com/api';
const LOCAL_API = 'http://localhost:8080/api';
const RETIRED_API_HOST = 'bunkmate-api.duckdns.org';

function isLoopback(hostname: string): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

export function resolveApiBase(configured: string | undefined, pageHostname: string): string {
  const local = isLoopback(pageHostname);
  const fallback = local ? LOCAL_API : PRODUCTION_API;
  if (!configured?.trim()) return fallback;
  try {
    const url = new URL(configured.trim());
    // Vercel builds may still contain the URL from the retired VM deployment.
    if (url.hostname === RETIRED_API_HOST) return PRODUCTION_API;
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return fallback;
    if (!local && isLoopback(url.hostname)) return fallback;
    if (url.username || url.password || url.search || url.hash) return fallback;
    return url.href.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

export function googleOAuthUrl(apiBase: string): string {
  return new URL('/oauth2/authorization/google', apiBase).href;
}
