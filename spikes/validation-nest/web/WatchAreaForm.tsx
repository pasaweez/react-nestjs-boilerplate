// Tiny React form. Same zod schema object the API imports (packages/contracts).
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { WatchAreaInput } from '../packages/contracts/src/index.js';

export function WatchAreaForm({ onSave }: { onSave: (v: WatchAreaInput) => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm<WatchAreaInput>({ resolver: zodResolver(WatchAreaInput) });
  return (
    <form onSubmit={handleSubmit(onSave)}>
      <input {...register('name')} />{errors.name && <span>{errors.name.message}</span>}
      <input type="number" {...register('lat', { valueAsNumber: true })} />{errors.lat && <span>{errors.lat.message}</span>}
      <input type="number" {...register('alerts.pm25', { valueAsNumber: true })} />{errors.alerts?.pm25 && <span>{errors.alerts.pm25.message}</span>}
      <select {...register('prefs.units')}><option value="metric">metric</option><option value="imperial">imperial</option></select>
      <button type="submit">Save</button>
    </form>
  );
}
