import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { z } from 'zod';
import { SettingsPage } from '@/shared/pages/Settings';

export const Route = createFileRoute('/_app/settings')({
  validateSearch: z.object({ unit: z.enum(['metric', 'imperial']).default('metric').catch('metric') }),
  component: Settings,
});

function Settings() {
  const { unit } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return <SettingsPage unit={unit} onUnitChange={(u) => navigate({ search: { unit: u } })} />;
}
