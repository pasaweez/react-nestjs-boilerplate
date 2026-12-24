/**
 * web core (short). Core pages are file routes: `/` (index, signed-in home), `/sign-in`,
 * `/settings/security` (2FA, passkeys), `/settings/webhooks` (endpoints, test, deliveries),
 * `/settings/api-keys`. `src/routes/__root.tsx` holds the layout and reads `examples.nav`.
 * Data through orval hooks from `src/api/gen/` (generated from apps/api/openapi.json).
 * `src/api/mutator.ts` is the fetch mutator: credentials 'include', throws ApiError on non-2xx.
 * Example pages are file routes under `src/routes/examples/`; the router plugin regenerates
 * `routeTree.gen.ts` at build, so deleting the folder removes the routes.
 */
export interface WebExamples {
  /** Links shown in the layout's "Examples" menu. */
  readonly nav: readonly { readonly to: string; readonly label: string }[];
}

export const noExamples: WebExamples = { nav: [] };
