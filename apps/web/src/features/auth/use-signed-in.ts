import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { nextFromLocation } from '../../lib/next.ts';
import { nextStep } from './result.ts';

/** Call with the data of a successful sign-in or sign-up. */
export function useSignedIn() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async (data: unknown) => {
    // Nothing cached for an earlier user may show again.
    queryClient.clear();
    if (nextStep(data) !== 'home') return;
    const next = nextFromLocation();
    if (next) window.location.assign(next);
    else await navigate({ to: '/' });
  };
}
