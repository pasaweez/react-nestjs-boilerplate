import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { detectLocale, loadLocale, savedLocale } from './i18n.ts';
import { APP_PATH } from './config.ts';
import './index.css';
import { parseSearch, stringifySearch } from './lib/search.ts';
import { routeTree } from './routeTree.gen.ts';

const queryClient = new QueryClient({
  // A 4xx answer does not change on a retry.
  defaultOptions: { queries: { retry: false } },
});
const router = createRouter({
  routeTree,
  basepath: APP_PATH,
  context: { queryClient },
  parseSearch,
  stringifySearch,
  defaultErrorComponent: () => (
    <p role="alert" className="p-4">
      <Trans>Something went wrong. Reload the page.</Trans>
    </p>
  ),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const root = createRoot(document.getElementById('root')!);

const locale = detectLocale(savedLocale(), navigator.languages);

loadLocale(locale)
  .catch(() => loadLocale('en'))
  .then(
    () =>
      root.render(
        <StrictMode>
          <I18nProvider i18n={i18n}>
            <QueryClientProvider client={queryClient}>
              <RouterProvider router={router} />
            </QueryClientProvider>
          </I18nProvider>
        </StrictMode>,
      ),
    // No catalog, so no Lingui here: plain text instead of a blank page.
    () =>
      root.render(
        <p role="alert" className="p-4">
          Something went wrong. Reload the page.
        </p>,
      ),
  );
