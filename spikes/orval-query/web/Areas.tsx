import { useGetArea, useCreateArea } from '../gen/tags/endpoints/areas/areas';
import { useListStations } from '../gen/tags/endpoints/stations/stations';
import type { CreateAreaBody } from '../gen/tags/model';

export const auth = { fetch: { headers: { authorization: 'Bearer demo' } } };

export const sample: CreateAreaBody = {
  name: 'Bang Na home', lat: 13.67, lon: 100.6, radiusKm: 5,
  alerts: { pm25: 50, temperatureMax: 38, windGust: 60, rain: 20 },
  tags: ['home'], severity: 'warning', cooldownMinutes: 30,
  quietHours: { start: '22:00', end: '07:00' },
  prefs: { units: 'metric', digest: 'daily', notifyEmail: true, notifyWebhook: false },
};

export function Stations({ district }: { district: string }) {
  const q = useListStations({ district, minPm25: 20, page: 1 });
  if (!q.data) return <p>loading</p>;
  if (q.data.status !== 200) return <p>error {q.data.status}</p>;
  return <ul>{q.data.data.items.map((s) => <li key={s.id}>{s.name} {s.pm25}</li>)}<li>total {q.data.data.total}</li></ul>;
}

export function AreaPanel({ id }: { id: number }) {
  const area = useGetArea(id, auth);
  const create = useCreateArea(auth);
  return (
    <div>
      <button onClick={() => create.mutate({ data: sample })}>create</button>
      {create.data?.status === 201 && <span>created {create.data.data.id}</span>}
      {area.data?.status === 200 && <h2>{area.data.data.name} / {area.data.data.severity}</h2>}
    </div>
  );
}
