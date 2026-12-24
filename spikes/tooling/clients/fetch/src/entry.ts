import createClient from 'openapi-fetch';
import type { paths } from './gen/schema';
const api = createClient<paths>({ baseUrl: 'http://127.0.0.1:56501' });
export const login = (email: string, password: string) => api.POST('/login', { body: { email, password } });
export const quakes = (minMag: number) => api.GET('/quakes', { params: { query: { minMag } } });
export const areas = (token: string) => api.GET('/areas', { headers: { authorization: `Bearer ${token}` } });
