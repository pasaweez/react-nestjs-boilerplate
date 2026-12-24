import { createFileRoute } from '@tanstack/react-router';
import { ApiKeys } from '../../../features/api-keys/api-keys.tsx';

export const Route = createFileRoute('/_authed/settings/api-keys')({
  component: ApiKeys,
});
