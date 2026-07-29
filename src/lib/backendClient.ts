export interface User {
  id: string;
  aud?: string;
  role?: string;
  email?: string;
  phone?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  last_sign_in_at?: string | null;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
  raw_app_meta_data?: Record<string, unknown>;
  raw_user_meta_data?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface Session {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  user: User;
}

type BackendError = {
  message: string;
  code?: string;
  details?: unknown;
  hint?: string;
  status?: number;
};

type QueryResult<T = any> = {
  data: T;
  error: BackendError | null;
  count?: any;
  status?: number;
  statusText?: string;
};

type SelectOptions = {
  count?: 'exact' | 'planned' | 'estimated';
  head?: boolean;
};

type OrderOptions = {
  ascending?: boolean;
  nullsFirst?: boolean;
  foreignTable?: string;
};

type UpsertOptions = {
  onConflict?: string;
  ignoreDuplicates?: boolean;
};

type AuthChangeEvent = 'INITIAL_SESSION' | 'SIGNED_IN' | 'SIGNED_OUT' | 'USER_UPDATED' | 'PASSWORD_RECOVERY';

const AUTH_STORAGE_KEY = 'fichaje_backend_session';

const rawApiUrl =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_BACKEND_URL ||
  '/api';

export const apiUrl = normalizeApiUrl(rawApiUrl);

function normalizeApiUrl(raw: string): string {
  const value = raw || '/api';
  if (value.startsWith('http')) return value.replace(/\/$/, '');
  if (typeof window === 'undefined') return value.replace(/\/$/, '');
  const path = value.startsWith('/') ? value : `/${value}`;
  return `${window.location.origin}${path}`.replace(/\/$/, '');
}

function readStoredSession(): Session | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
}

function storeSession(session: Session | null) {
  if (typeof window === 'undefined') return;
  if (session) {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } else {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  }
}

function getAuthHeaders(): Record<string, string> {
  const session = readStoredSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

async function parseResponseError(response: Response): Promise<BackendError> {
  let body: any = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return {
    message: body?.message || body?.error || response.statusText || 'Error de backend',
    code: body?.code,
    details: body?.details || body,
    status: response.status,
  };
}

function normalizeSession(payload: any): Session | null {
  const session = payload?.session || payload;
  if (!session?.access_token || !session?.user) return null;
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    token_type: session.token_type || 'bearer',
    user: session.user,
  };
}

function encodeFilterValue(value: unknown): string {
  if (value === null) return 'null';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function parseCount(response: Response): number | null {
  const contentRange = response.headers.get('Content-Range');
  if (!contentRange) return null;
  const total = contentRange.split('/').pop();
  if (!total || total === '*') return null;
  const parsed = Number(total);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  const authHeaders = getAuthHeaders();
  Object.entries(authHeaders).forEach(([key, value]) => headers.set(key, value));
  return headers;
}

class BackendQueryBuilder<T = any[]> implements PromiseLike<QueryResult<T>> {
  private action: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private columns = '*';
  private selectOptions: SelectOptions = {};
  private filters: Array<[string, string]> = [];
  private orders: string[] = [];
  private limitValue: number | null = null;
  private body: unknown;
  private singleMode: 'single' | 'maybeSingle' | null = null;
  private upsertOptions: UpsertOptions = {};

  constructor(private readonly table: string) {}

  select(columns = '*', options: SelectOptions = {}) {
    this.columns = columns;
    this.selectOptions = options || {};
    return this;
  }

  insert(values: unknown) {
    this.action = 'insert';
    this.body = values;
    return this;
  }

  update(values: unknown) {
    this.action = 'update';
    this.body = values;
    return this;
  }

  delete() {
    this.action = 'delete';
    return this;
  }

  upsert(values: unknown, options: UpsertOptions = {}) {
    this.action = 'upsert';
    this.body = values;
    this.upsertOptions = options;
    return this;
  }

  eq(column: string, value: unknown) {
    return this.addFilter(column, `eq.${encodeFilterValue(value)}`);
  }

  neq(column: string, value: unknown) {
    return this.addFilter(column, `neq.${encodeFilterValue(value)}`);
  }

  gt(column: string, value: unknown) {
    return this.addFilter(column, `gt.${encodeFilterValue(value)}`);
  }

  gte(column: string, value: unknown) {
    return this.addFilter(column, `gte.${encodeFilterValue(value)}`);
  }

  lt(column: string, value: unknown) {
    return this.addFilter(column, `lt.${encodeFilterValue(value)}`);
  }

  lte(column: string, value: unknown) {
    return this.addFilter(column, `lte.${encodeFilterValue(value)}`);
  }

  like(column: string, value: string) {
    return this.addFilter(column, `like.${value}`);
  }

  ilike(column: string, value: string) {
    return this.addFilter(column, `ilike.${value}`);
  }

  is(column: string, value: boolean | null) {
    return this.addFilter(column, `is.${encodeFilterValue(value)}`);
  }

  in(column: string, values: unknown[]) {
    const encoded = values.map(value => {
      const text = encodeFilterValue(value);
      return text.includes(',') ? `"${text.replace(/"/g, '\\"')}"` : text;
    });
    return this.addFilter(column, `in.(${encoded.join(',')})`);
  }

  not(column: string, operator: string, value: unknown) {
    if (operator === 'is') return this.neq(column, value);
    return this.addFilter(column, `not.${operator}.${encodeFilterValue(value)}`);
  }

  or(expression: string) {
    const wrapped = expression.startsWith('(') ? expression : `(${expression})`;
    this.filters.push(['or', wrapped]);
    return this;
  }

  order(column: string, options: OrderOptions = {}) {
    this.orders.push(`${column}.${options.ascending === false ? 'desc' : 'asc'}`);
    return this;
  }

  limit(count: number) {
    this.limitValue = count;
    return this;
  }

  range(from: number, to: number) {
    this.limitValue = Math.max(0, to - from + 1);
    return this;
  }

  single() {
    this.singleMode = 'single';
    return this as unknown as PromiseLike<QueryResult<T extends Array<infer U> ? U : T>>;
  }

  maybeSingle() {
    this.singleMode = 'maybeSingle';
    return this as unknown as PromiseLike<QueryResult<T extends Array<infer U> ? U : T>>;
  }

  then<TResult1 = QueryResult<T>, TResult2 = never>(
    onfulfilled?: ((value: QueryResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private addFilter(column: string, expression: string) {
    this.filters.push([column, expression]);
    return this;
  }

  private async execute(): Promise<QueryResult<T>> {
    const url = new URL(`${apiUrl}/rest/v1/${this.table}`);
    url.searchParams.set('select', this.columns);
    this.filters.forEach(([key, value]) => url.searchParams.append(key, value));
    this.orders.forEach(order => url.searchParams.append('order', order));
    if (this.limitValue !== null) url.searchParams.set('limit', String(this.limitValue));
    if (this.action === 'upsert' && this.upsertOptions.onConflict) {
      url.searchParams.set('on_conflict', this.upsertOptions.onConflict);
    }

    const headers = buildHeaders();
    let method = 'GET';

    if (this.action === 'insert' || this.action === 'upsert') method = 'POST';
    if (this.action === 'update') method = 'PATCH';
    if (this.action === 'delete') method = 'DELETE';
    if (this.selectOptions.head) method = 'HEAD';

    if (this.action !== 'select' && !this.selectOptions.head) {
      headers.set('Content-Type', 'application/json');
    }

    const prefer: string[] = [];
    if (this.selectOptions.count) prefer.push(`count=${this.selectOptions.count}`);
    if (this.action !== 'select') prefer.push('return=representation');
    if (this.action === 'upsert') {
      prefer.push(this.upsertOptions.ignoreDuplicates ? 'resolution=ignore-duplicates' : 'resolution=merge-duplicates');
    }
    if (prefer.length > 0) headers.set('Prefer', prefer.join(','));

    if (this.singleMode) {
      headers.set('Accept', 'application/vnd.pgrst.object+json');
    }

    const response = await fetch(url.toString(), {
      method,
      headers,
      body: this.action !== 'select' && method !== 'HEAD' ? JSON.stringify(this.body) : undefined,
    });

    const count = parseCount(response);
    if (!response.ok) {
      const error = await parseResponseError(response);
      if (this.singleMode === 'maybeSingle' && response.status === 404) {
        return { data: null as T, error: null, count, status: response.status, statusText: response.statusText };
      }
      if (this.singleMode && response.status === 404) {
        error.code = 'PGRST116';
      }
      return { data: null as T, error, count, status: response.status, statusText: response.statusText };
    }

    if (method === 'HEAD') {
      return { data: null as T, error: null, count, status: response.status, statusText: response.statusText };
    }

    const data = (await response.json()) as T;
    return { data, error: null, count, status: response.status, statusText: response.statusText };
  }
}

class BackendStorageBucket {
  constructor(private readonly bucket: string) {}

  async upload(path: string, file: Blob | ArrayBuffer | Uint8Array | string, options: { cacheControl?: string; contentType?: string; upsert?: boolean } = {}) {
    const headers = buildHeaders();
    if (options.contentType) headers.set('Content-Type', options.contentType);
    const response = await fetch(`${apiUrl}/storage/v1/object/${this.bucket}/${path}`, {
      method: options.upsert ? 'PUT' : 'POST',
      headers,
      body: file as BodyInit,
    });

    if (!response.ok) {
      return { data: null, error: await parseResponseError(response) };
    }

    return { data: await response.json(), error: null };
  }

  async remove(paths: string[]) {
    const results = [];
    for (const path of paths) {
      const response = await fetch(`${apiUrl}/storage/v1/object/${this.bucket}/${path}`, {
        method: 'DELETE',
        headers: buildHeaders(),
      });
      if (!response.ok) {
        return { data: null, error: await parseResponseError(response) };
      }
      results.push(await response.json());
    }
    return { data: results, error: null };
  }

  async list(path = '') {
    const response = await fetch(`${apiUrl}/storage/v1/object/list/${this.bucket}`, {
      method: 'POST',
      headers: buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prefix: path }),
    });

    if (!response.ok) {
      return { data: null, error: await parseResponseError(response) };
    }

    return { data: await response.json(), error: null };
  }

  getPublicUrl(path: string) {
    return {
      data: {
        publicUrl: `${apiUrl}/storage/v1/object/public/${this.bucket}/${path}`,
      },
    };
  }
}

class NoopRealtimeChannel {
  on(event: string, filter: unknown, callback: (payload: any) => void): this;
  on(event: string, callback: (payload: any) => void): this;
  on(..._args: any[]) {
    return this;
  }

  subscribe(callback?: (status: string) => void) {
    callback?.('SUBSCRIBED');
    return this;
  }

  unsubscribe() {
    return Promise.resolve('ok');
  }
}

const authListeners = new Set<(event: AuthChangeEvent, session: Session | null) => void>();

function notifyAuthListeners(event: AuthChangeEvent, session: Session | null) {
  authListeners.forEach(listener => listener(event, session));
}

export const backend = {
  from<T = any[]>(table: string) {
    return new BackendQueryBuilder<T>(table);
  },

  async rpc<T = any>(functionName: string, args: Record<string, unknown> = {}): Promise<QueryResult<T>> {
    const response = await fetch(`${apiUrl}/rest/v1/rpc/${functionName}`, {
      method: 'POST',
      headers: buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(args),
    });

    if (!response.ok) {
      return { data: null as T, error: await parseResponseError(response), status: response.status, statusText: response.statusText };
    }

    return { data: await response.json(), error: null, status: response.status, statusText: response.statusText };
  },

  auth: {
    async getSession() {
      return { data: { session: readStoredSession() }, error: null };
    },

    onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
      authListeners.add(callback);
      setTimeout(() => callback('INITIAL_SESSION', readStoredSession()), 0);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              authListeners.delete(callback);
            },
          },
        },
      };
    },

    async signInWithPassword(credentials: { email: string; password: string }) {
      const response = await fetch(`${apiUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });

      if (!response.ok) {
        return { data: { user: null, session: null }, error: await parseResponseError(response) };
      }

      const payload = await response.json();
      const session = normalizeSession(payload);
      storeSession(session);
      notifyAuthListeners('SIGNED_IN', session);
      return { data: { user: session?.user ?? null, session }, error: null };
    },

    async signUp(payload: { email: string; password: string; options?: { data?: Record<string, unknown> }; data?: Record<string, unknown> }) {
      const response = await fetch(`${apiUrl}/auth/v1/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        return { data: { user: null, session: null }, error: await parseResponseError(response) };
      }

      const body = await response.json();
      const session = normalizeSession(body);
      return { data: { user: session?.user ?? body.user ?? null, session }, error: null };
    },

    async getUser() {
      const response = await fetch(`${apiUrl}/auth/v1/user`, {
        method: 'GET',
        headers: buildHeaders(),
      });

      if (!response.ok) {
        return { data: { user: null }, error: await parseResponseError(response) };
      }

      return { data: { user: await response.json() as User }, error: null };
    },

    async resetPasswordForEmail(email: string) {
      const response = await fetch(`${apiUrl}/auth/v1/recover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        return { data: null, error: await parseResponseError(response) };
      }

      return { data: await response.json(), error: null };
    },

    async signOut() {
      await fetch(`${apiUrl}/auth/v1/logout`, {
        method: 'POST',
        headers: buildHeaders(),
      }).catch(() => null);
      storeSession(null);
      notifyAuthListeners('SIGNED_OUT', null);
      return { error: null };
    },
  },

  storage: {
    from(bucket: string) {
      return new BackendStorageBucket(bucket);
    },
  },

  channel(..._args: any[]) {
    return new NoopRealtimeChannel();
  },

  removeChannel(channel: { unsubscribe?: () => unknown }) {
    channel.unsubscribe?.();
    return Promise.resolve('ok');
  },
};
