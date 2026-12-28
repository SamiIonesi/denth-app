export const API_BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

const ACCESS_KEY = 'denth.access';
const REFRESH_KEY = 'denth.refresh';

/** Fired when the session can no longer be refreshed, so the UI can go back to the login page. */
export const SESSION_EXPIRED_EVENT = 'denth:session-expired';

/*
  Token storage: localStorage keeps the session across reloads and is simple to reason about.
  Trade-off (documented for the thesis): a script injected into the page could read it, so the
  backend sends strict security headers (helmet) and the app never renders untrusted HTML.
*/
export const tokens = {
  get access() {
    return localStorage.getItem(ACCESS_KEY);
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY);
  },
  set(access: string, refresh?: string) {
    localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown | FormData;
  /** Set to false for public endpoints (no Authorization header, no refresh attempt). */
  auth?: boolean;
};

function messageFrom(data: unknown, fallback: string) {
  if (data && typeof data === 'object' && 'message' in data) {
    const m = (data as { message: unknown }).message;
    if (Array.isArray(m)) return m.join('; ');
    if (typeof m === 'string') return m;
  }
  return fallback;
}

let refreshing: Promise<boolean> | null = null;

/** One refresh at a time: parallel requests that fail with 401 share the same refresh call. */
function refreshAccessToken(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = tokens.refresh;
    if (!refreshToken) return false;
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { accessToken: string; refreshToken?: string };
      tokens.set(data.accessToken, data.refreshToken);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Sends the request with the access token; on 401 refreshes once and retries. */
async function request(path: string, { method = 'GET', body, auth = true }: RequestOptions): Promise<Response> {
  const isForm = body instanceof FormData;
  const send = () =>
    fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...(auth && tokens.access ? { Authorization: `Bearer ${tokens.access}` } : {}),
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });

  let res: Response;
  try {
    res = await send();
  } catch {
    throw new ApiError(0, 'network');
  }

  if (res.status === 401 && auth && tokens.refresh) {
    if (await refreshAccessToken()) {
      res = await send();
    } else {
      tokens.clear();
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
  }
  return res;
}

export async function api<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await request(path, options);
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) throw new ApiError(res.status, messageFrom(data, res.statusText));
  return data as T;
}

/** Authenticated file download: a plain link cannot carry the Authorization header. */
export async function apiDownload(path: string): Promise<{ blob: Blob; filename: string | null }> {
  const res = await request(path, {});
  if (!res.ok) throw new ApiError(res.status, res.statusText);
  const match = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '');
  return { blob: await res.blob(), filename: match ? match[1] : null };
}
