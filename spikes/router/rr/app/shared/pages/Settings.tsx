import { Button } from '@/components/ui/button';

export type Unit = 'metric' | 'imperial';
export function SettingsPage({ unit, onUnitChange }: { unit: Unit; onUnitChange: (u: Unit) => void }) {
  const t = 33;
  return (
    <div className="flex flex-col gap-3 p-6">
      <h1 className="text-xl font-semibold">Settings</h1>
      <div className="flex gap-2">
        {(['metric', 'imperial'] as const).map((u) => (
          <Button key={u} variant={u === unit ? 'default' : 'outline'} onClick={() => onUnitChange(u)}>{u}</Button>
        ))}
      </div>
      <p data-testid="unit">Unit: {unit}. Example: {unit === 'metric' ? `${t} C` : `${Math.round(t * 1.8 + 32)} F`}</p>
    </div>
  );
}
