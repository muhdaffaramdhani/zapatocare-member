export interface RouteMatch {
  name:
    | 'customer-login'
    | 'customer-kartu'
    | 'customer-riwayat'
    | 'customer-akun'
    | 'owner-login'
    | 'owner-home'
    | 'owner-scan'
    | 'owner-members'
    | 'owner-member-new'
    | 'owner-member-detail'
    | 'owner-transaksi'
    | 'owner-pengingat'
    | 'owner-pengaturan';
  params: Record<string, string>;
  query: URLSearchParams;
  pathname: string;
}

export function matchRoute(fullUrl: string = window.location.pathname + window.location.search): RouteMatch {
  const url = new URL(fullUrl, window.location.origin);
  let pathname = url.pathname.replace(/\/+$/, '') || '/';
  const query = url.searchParams;

  if (pathname === '/' || pathname === '/masuk') {
    return { name: 'customer-login', params: {}, query, pathname };
  }
  if (pathname === '/kartu') {
    return { name: 'customer-kartu', params: {}, query, pathname };
  }
  if (pathname === '/riwayat') {
    return { name: 'customer-riwayat', params: {}, query, pathname };
  }
  if (pathname === '/akun') {
    return { name: 'customer-akun', params: {}, query, pathname };
  }
  if (pathname === '/owner' || pathname.startsWith('/owner/')) {
    const adminPath = pathname.replace(/^\/owner/, '/admin');
    window.history.replaceState(null, '', `${adminPath}${window.location.search}`);
    pathname = adminPath;
  }

  if (pathname === '/admin/masuk') {
    return { name: 'owner-login', params: {}, query, pathname };
  }
  if (pathname === '/admin') {
    return { name: 'owner-home', params: {}, query, pathname };
  }
  if (pathname === '/admin/scan') {
    return { name: 'owner-scan', params: {}, query, pathname };
  }
  if (pathname === '/admin/member') {
    return { name: 'owner-members', params: {}, query, pathname };
  }
  if (pathname === '/admin/member/baru') {
    return { name: 'owner-member-new', params: {}, query, pathname };
  }
  if (pathname === '/admin/pengingat') {
    return { name: 'owner-pengingat', params: {}, query, pathname };
  }
  if (pathname === '/admin/pengaturan') {
    return { name: 'owner-pengaturan', params: {}, query, pathname };
  }

  const memberMatch = pathname.match(/^\/admin\/member\/([^/]+)$/);
  if (memberMatch) {
    return {
      name: 'owner-member-detail',
      params: { kode: decodeURIComponent(memberMatch[1]) },
      query,
      pathname,
    };
  }

  const txMatch = pathname.match(/^\/admin\/transaksi\/([^/]+)$/);
  if (txMatch) {
    return {
      name: 'owner-transaksi',
      params: { kode: decodeURIComponent(txMatch[1]) },
      query,
      pathname,
    };
  }

  return { name: 'customer-login', params: {}, query, pathname };
}

type RouteListener = (match: RouteMatch) => void;
const listeners = new Set<RouteListener>();
let initialized = false;

export function navigate(to: string, replace = false): void {
  const target = new URL(to, window.location.origin);
  const nextUrl = target.pathname + target.search;
  if (replace) {
    window.history.replaceState({}, '', nextUrl);
  } else {
    window.history.pushState({}, '', nextUrl);
  }
  const match = matchRoute(nextUrl);
  for (const listener of listeners) {
    listener(match);
  }
}

export function subscribeRouter(listener: RouteListener): () => void {
  listeners.add(listener);
  if (!initialized) {
    initialized = true;
    window.addEventListener('popstate', () => {
      const match = matchRoute();
      for (const fn of listeners) {
        fn(match);
      }
    });
  }
  return () => {
    listeners.delete(listener);
  };
}

export function isDesktopViewport(): boolean {
  return window.innerWidth >= 1024;
}
