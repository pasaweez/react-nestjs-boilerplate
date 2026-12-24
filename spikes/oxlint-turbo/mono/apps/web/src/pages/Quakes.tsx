import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function Quakes() {
  const q = useQuery({
    queryKey: ['quakes'],
    queryFn: async () =>
      (await api.GET('/quakes', { params: { query: { minMag: 2 } } })).data ??
      [],
  });
  return (
    <section className="m-8">
      <h1 className="text-xl font-semibold">Live quakes</h1>
      <p className="text-gray-500">
        Live push placeholder: Socket.IO view goes here.
      </p>
      <ul>
        {(q.data ?? []).map((x) => (
          <li key={x.id}>
            M{x.mag} {x.place}
          </li>
        ))}
      </ul>
    </section>
  );
}
