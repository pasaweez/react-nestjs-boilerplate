interface AreaInput { name: string; lat: number; lon: number; radiusKm: number; minMagnitude: number }
interface Area extends AreaInput { id: number }
interface ErrorBody { error: string }
interface FieldError { field: string; message: string }
interface ValidationError { errors: FieldError[] }
type AddAreaResult =
  | { ok: true; status: 201; data: Area }
  | { ok: false; status: 400; error: ValidationError }
  | { ok: false; status: 401; error: ErrorBody }
  | { ok: false; status: number; error: unknown };
const BASE_URL = "http://127.0.0.1:56415";
export async function addArea(token: string): Promise<AddAreaResult> {
  const body: AreaInput = { name: "Tokyo", lat: 35.6, lon: 139.7, radiusKm: 100, minMagnitude: 4 };
  const res = await fetch(`${BASE_URL}/me/areas`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json: unknown = await res.json().catch(() => undefined);
  switch (res.status) {
    case 201: return { ok: true, status: 201, data: json as Area };
    case 400: return { ok: false, status: 400, error: json as ValidationError };
    case 401: return { ok: false, status: 401, error: json as ErrorBody };
    default: return { ok: false, status: res.status, error: json };
  }
}
console.log(JSON.stringify(await addArea('demo')), JSON.stringify(await addArea('bad')));
