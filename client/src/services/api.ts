const defaultApiBase = process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:5000/api';

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || defaultApiBase).replace(/\/+$/, '');

type ApiOptions = Omit<RequestInit, 'body'> & { body?: unknown };

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const body = options.body;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      },
      body: body === undefined ? undefined : ((isForm ? body : JSON.stringify(body)) as BodyInit)
    });
  } catch {
    throw new Error(
      `Cannot reach the API at ${API_BASE}. Check that the backend is running and NEXT_PUBLIC_API_URL is correct.`
    );
  }
  const data = await response.json().catch(() => ({ message: 'Unexpected server response.' }));
  if (!response.ok) throw new Error(data.message || 'Request failed.');
  return data as T;
}
