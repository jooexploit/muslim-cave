import { listenerPages, type ListenerContext, type ListenerEventName } from '@muslim-cave/types';

export function listenerContext(): ListenerContext {
  const root = location.pathname.split('/')[1] || 'home';
  return {
    page: listenerPages.find((page) => page === root) ?? 'other',
    device: innerWidth < 640 ? 'phone' : innerWidth < 1024 ? 'tablet' : 'desktop',
  };
}

export function sharingEnabled() {
  try {
    return (
      localStorage.getItem('mc_share_stats') !== 'off' &&
      navigator.doNotTrack !== '1' &&
      !(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl
    );
  } catch {
    return false;
  }
}

const recent = new Map<string, number>();
export function record(event: ListenerEventName, detail?: string) {
  if (typeof window === 'undefined' || location.pathname.startsWith('/admin')) return;
  if (['favorite_added', 'track_end', 'job_completed'].includes(event)) {
    window.dispatchEvent(new Event('mc:milestone'));
  }
  if (!sharingEnabled()) return;
  const context = listenerContext();
  if (event.endsWith('_error')) {
    const key = event + context.page + detail;
    if (Date.now() - (recent.get(key) || 0) < 60000 || recent.size >= 40) return;
    recent.set(key, Date.now());
  }
  void fetch('/api/insights/events', {
    method: 'POST',
    keepalive: true,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...context, event, detail }),
  }).catch(() => {});
}

export function reportError(event: 'script_error' | 'promise_error' | 'render_error', error: unknown) {
  const known = [
    'TypeError',
    'ReferenceError',
    'SyntaxError',
    'RangeError',
    'ChunkLoadError',
    'NetworkError',
    'AbortError',
  ];
  const name = error instanceof Error && known.includes(error.name) ? error.name : 'Error';
  const source =
    error instanceof Error && typeof error.stack === 'string'
      ? error.stack.match(
          /\/_next\/static\/chunks\/(?:[\w/-]+\/)?([a-f0-9-]{1,64}\.js:\d{1,8}:\d{1,8})\b/,
        )?.[1]
      : null;
  record(event, source ? name + '@' + source : name);
}

export function offerSupport(now: number, storage: Storage, session: Storage) {
  const key = 'mc_support_after';
  if (session.getItem(key) || Number(storage.getItem(key)) > now) return false;
  const count = Number(session.getItem('mc_milestones')) + 1;
  session.setItem('mc_milestones', String(count));
  if (count < 2) return false;
  session.setItem(key, '1');
  if (Math.random() >= 0.25) return false;
  storage.setItem(key, String(now + 7 * 86400000));
  return true;
}
