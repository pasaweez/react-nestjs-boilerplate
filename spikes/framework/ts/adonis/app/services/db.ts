import pg from 'pg'

export const SECRET = 'spike-secret-spike-secret-spike-0'
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:spike@127.0.0.1:55433/spike',
  max: 10,
})
export const toArea = (r: any) => ({ id: r.id, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radius_km, minMagnitude: r.min_magnitude })
