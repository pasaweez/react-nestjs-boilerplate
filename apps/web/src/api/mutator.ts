import { t } from '@lingui/core/macro';
import { API_URL, BASE_PATH } from '../config.ts';
import { unreachable } from '../features/auth/result.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, body: unknown) {
    const { message } = (body ?? {}) as { message?: unknown };
    // Validation errors come as a list, one line per field.
    const text = Array.isArray(message) ? message.join('. ') : message;
    super(
      typeof text === 'string' && text
        ? text
        : t`API request failed with status ${status}`,
    );
    this.status = status;
    this.body = body;
  }
}

/** The error type of every orval hook. The body of an `ApiError` is `Body`, but unchecked. */
export type ErrorType<_Body> = Error;

/** Longer than the 10 s that api waits for events, so its answer comes first. */
const TIMEOUT_MS = 15_000;
/** A file on a slow line. 5 MB in this time is about 0.35 Mbit/s. */
const UPLOAD_TIMEOUT_MS = 120_000;

/** The fetch behind every orval hook: sends the session cookie, throws on non-2xx. */
export async function apiFetch<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const limit = AbortSignal.timeout(
    options?.body instanceof FormData ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS,
  );
  const caller = options?.signal;
  let response: Response;
  let text: string;
  try {
    // The generated paths have no base path.
    const path = url.startsWith('/api/') ? BASE_PATH + url : url;
    response = await fetch(new URL(path, API_URL), {
      ...options,
      credentials: 'include',
      signal: caller ? AbortSignal.any([caller, limit]) : limit,
    });
    text = await response.text();
  } catch (error) {
    if (caller?.aborted) throw error;
    if (!limit.aborted) throw new Error(unreachable(), { cause: error });
    const isRead = (options?.method ?? 'GET').toUpperCase() === 'GET';
    throw new Error(
      isRead
        ? t`The server took too long to answer. Try again.`
        : t`The server took too long to answer. The change may or may not be saved: reload the page before you try again.`,
      { cause: error },
    );
  }
  const json = response.headers.get('content-type')?.includes('json');
  const body: unknown = text && json ? JSON.parse(text) : text || undefined;
  if (!response.ok) throw new ApiError(response.status, body);
  return body as T;
}
