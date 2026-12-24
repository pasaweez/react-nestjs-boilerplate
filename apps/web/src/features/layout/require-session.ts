import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { getGetMeQueryOptions } from '../../api/gen/api.ts';
import { ApiError } from '../../api/mutator.ts';

/**
 * The signed-in user, or a redirect to /sign-in. A settings page comes back as `next`; any other
 * page keeps its query.
 */
export async function requireSession(
  queryClient: QueryClient,
  { pathname, href }: { pathname: string; href: string },
) {
  try {
    return await queryClient.fetchQuery(getGetMeQueryOptions());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect({
        to: '/sign-in',
        search: pathname.startsWith('/settings/') ? { next: href } : true,
        throw: true,
      });
    }
    throw error;
  }
}
