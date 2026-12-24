import { useSearchParams } from 'react-router';
import { z } from 'zod';
import { SettingsPage } from '@/shared/pages/Settings';

const unitSchema = z.enum(['metric', 'imperial']).catch('metric');

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const unit = unitSchema.parse(params.get('unit'));
  return <SettingsPage unit={unit} onUnitChange={(u) => setParams({ unit: u })} />;
}
