const BASE = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:56601';
export const getToken = () => localStorage.getItem('token');
export const setToken = (t: string | null) => (t ? localStorage.setItem('token', t) : localStorage.removeItem('token'));

export const customFetch = async <T>(url: string, init: RequestInit): Promise<T> => {
  const token = getToken();
  const res = await fetch(BASE + url, { ...init, headers: { ...init.headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  const body = [204, 205, 304].includes(res.status) ? null : await res.text();
  const data = body ? JSON.parse(body) : {};
  if (!res.ok) throw Object.assign(new Error(data.error ?? res.statusText), { status: res.status });
  return { data, status: res.status, headers: res.headers } as T;
};
export default customFetch;
