/** Public build-time settings. Only `VITE_` variables reach the browser. */
export const API_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  'http://localhost:3000';
/** In front of every public path, for example `/shop`. */
export const BASE_PATH: string =
  (import.meta.env.VITE_BASE_PATH as string | undefined) ?? '';
/** Where the pages are. */
export const APP_PATH = `${BASE_PATH}/app`;
