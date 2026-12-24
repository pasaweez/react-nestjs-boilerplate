/** Public build-time settings. Only `VITE_` variables reach the browser. */
export const API_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  'http://localhost:3000';
