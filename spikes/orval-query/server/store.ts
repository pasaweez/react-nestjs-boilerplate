// Same work for every variant: an in-memory array. Handlers get already-validated values.
const districts = ['Bang Na', 'Din Daeng', 'Lat Phrao', 'Chatuchak', 'Khlong Toei'];
export const stations = Array.from({ length: 60 }, (_, i) => ({
  id: `st${i}`, name: `Station ${i}`, district: districts[i % districts.length]!, pm25: (i * 7) % 120,
}));
const areas: any[] = [];
export function saveArea(input: object) {
  const a = { id: areas.length + 1, createdAt: new Date().toISOString(), ...input };
  if (areas.length > 1000) areas.length = 0;
  areas.push(a);
  return a;
}
export function findStations(q: { district?: string; minPm25?: number; page: number }) {
  const all = stations.filter((s) => (q.district ? s.district === q.district : true) && (q.minPm25 === undefined || s.pm25 >= q.minPm25));
  const size = 20;
  return {
    items: all.slice((q.page - 1) * size, q.page * size), page: q.page, total: all.length,
    echo: { district: q.district, minPm25: q.minPm25, page: q.page, minPm25Type: typeof q.minPm25, pageType: typeof q.page },
  };
}
export const getArea = (id: number) => areas.find((a) => a.id === id);
