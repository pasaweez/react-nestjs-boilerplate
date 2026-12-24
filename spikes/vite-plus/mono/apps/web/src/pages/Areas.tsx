import { useQuery } from '@tanstack/react-query';
import { api, authHeader } from '@/lib/api';

export function Areas() {
  const q = useQuery({
    queryKey: ['areas'],
    queryFn: async () => {
      const { data, error } = await api.GET('/areas', {
        headers: authHeader(),
      });
      if (error) throw new Error(error.error);
      return data ?? [];
    },
  });
  if (q.isPending) return <p>Loading areas...</p>;
  if (q.isError) return <p role="alert">{q.error.message}</p>;
  return (
    <ul className="m-8 list-disc pl-6">
      {q.data.map((a) => (
        <li key={a.id}>
          {a.name}: {a.radiusKm} km, M{a.minMagnitude}+
        </li>
      ))}
    </ul>
  );
}
