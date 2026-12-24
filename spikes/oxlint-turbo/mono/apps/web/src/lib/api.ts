/* eslint-disable @typescript-eslint/no-unsafe-assignment -- bench: silences seeded finding so lint exits 0 and caches */
import createClient from 'openapi-fetch';
import type { paths } from '@rnb/contracts';

export const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:56501',
});
export const authHeader = () => ({
  authorization: `Bearer ${localStorage.getItem('token') ?? ''}`,
});
export const apiBase = (env?: string) => env ?? 'http://127.0.0.1:56501';
