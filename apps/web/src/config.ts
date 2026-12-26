/** Public build-time settings. Only `VITE_` variables reach the browser. */
// `||`, not `??`: an empty URL breaks `new URL` and `io`. Empty is the origin of the page.
export const API_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined) || location.origin;
/** In front of every public path, for example `/shop`. */
export const BASE_PATH: string =
  (import.meta.env.VITE_BASE_PATH as string | undefined) ?? '';
/** Where the pages are. */
export const APP_PATH = `${BASE_PATH}/app`;
