# HTTP contract (identical for all 10 servers)

Env: PORT, DATABASE_URL (default postgres://postgres:spike@127.0.0.1:55433/spike), RATE_LIMIT=off disables the limiter, logging off, pool max 10.
JWT: HS256, secret `spike-secret-spike-secret-spike-0`, claims sub="1", exp 15 min. Seeded user demo@example.com / password123 (constant compare).

| Route | Result |
|---|---|
| GET /health | 200 {"status":"ok"} (never rate limited) |
| GET /public/quakes?minMag=4 | 200 JSON array, max 50 items, `SELECT id,mag,place,time,lat,lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50`; minMag default 0. Limit 20 req / 10 s / IP, then 429 {"error":"rate_limited"} + Retry-After (integer seconds) |
| POST /auth/login {email,password} | 200 {"accessToken":"..."}; wrong credentials 401 {"error":"unauthorized"}; bad body 400 |
| GET /me/areas | no/invalid token: 401 {"error":"unauthorized"}; else 200 JSON array of {id,name,lat,lon,radiusKm,minMagnitude}, `WHERE user_id=$1 ORDER BY id LIMIT 50` |
| POST /me/areas | needs token (401). Body name 1-80 chars, lat -90..90, lon -180..180, radiusKm 1..500, minMagnitude 0..10 (all required, numbers must be JSON numbers). 201 + created area; invalid: 400 {"errors":[{"field":"lat","message":"..."}]} (one entry per bad field, `field` is the property name) |
| unknown route | 404 {"error":"not_found"} (application/json) |
| GET /boom (test-only) | handler throws; 500 {"error":"internal"} (application/json), no stack trace in body |
