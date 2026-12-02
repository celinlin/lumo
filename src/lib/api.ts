/** Tiny typed fetch wrapper. Cookies carry the session; the custom header is our CSRF guard. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, public data?: any) {
    super(code);
  }
}

async function req<T>(method: string, url: string, body?: any): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: { 'x-requested-with': 'lumo', ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json().catch(() => null) : await res.text();
  if (!res.ok) {
    if (res.status === 401 && !url.includes('/api/auth/') && url !== '/api/me') window.dispatchEvent(new CustomEvent('lumo:unauthorized'));
    throw new ApiError(res.status, (data && (data as any).error) || `http_${res.status}`, data);
  }
  return data as T;
}

export const api = {
  get: <T = any>(u: string) => req<T>('GET', u),
  post: <T = any>(u: string, b?: any) => req<T>('POST', u, b ?? {}),
  put: <T = any>(u: string, b?: any) => req<T>('PUT', u, b ?? {}),
  patch: <T = any>(u: string, b?: any) => req<T>('PATCH', u, b ?? {}),
  del: <T = any>(u: string) => req<T>('DELETE', u),
  upload: <T = any>(u: string, form: FormData) => req<T>('POST', u, form),
};
