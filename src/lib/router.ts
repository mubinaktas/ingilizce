import { useSyncExternalStore } from 'react';

/** Hash tabanlı basit yönlendirme: #/review/session → ['review', 'session'] */
function read(): string {
  const h = window.location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/';
}

export function useRoute(): { path: string; parts: string[] } {
  const path = useSyncExternalStore(
    (l) => {
      window.addEventListener('hashchange', l);
      return () => window.removeEventListener('hashchange', l);
    },
    read,
  );
  return { path, parts: path.split('/').filter(Boolean).map(decodeURIComponent) };
}

let internalNavs = 0;

export function navigate(to: string, replace = false) {
  const url = `#${to}`;
  if (replace) {
    history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    internalNavs++;
    window.location.hash = to;
  }
}

/** Uygulama içinde gelinen sayfaya geri döner; yoksa fallback'e gider. */
export function goBack(fallback = '/') {
  if (internalNavs > 0) {
    internalNavs--;
    history.back();
  } else navigate(fallback, true);
}
