import { API_URL } from '../config.ts';
import { UNREACHABLE } from '../features/auth/result.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, body: unknown) {
    const { message } = (body ?? {}) as { message?: unknown };
    super(
      typeof message === 'string'
        ? message
        : `API request failed with status ${status}`,
    );
    this.status = status;
    this.body = body;
  }
}

/** The fetch behind every orval hook: sends the session cookie, throws on non-2xx. */
export async function apiFetch<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(new URL(url, API_URL), {
      ...options,
      credentials: 'include',
    });
  } catch (error) {
    throw new Error(UNREACHABLE, { cause: error });
  }
  const text = await response.text();
  const json = response.headers.get('content-type')?.includes('json');
  const body: unknown = text && json ? JSON.parse(text) : text || undefined;
  if (!response.ok) throw new ApiError(response.status, body);
  return body as T;
}
