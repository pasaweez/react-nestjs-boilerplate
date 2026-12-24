#!/usr/bin/env bash
# Creates the base monorepo skeleton (tool-neutral part). Run once: bash mk-base.sh
set -euo pipefail
M="$(cd "$(dirname "$0")" && pwd)/mono"
mkdir -p "$M"/{packages/contracts/{spec,src},packages/db/src,apps/{api/{src,test},worker/{src,test},mcp/src,api-go,web}}
cd "$M"

cat > package.json <<'EOF'
{
  "name": "rnb-mono",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@11.25.0",
  "engines": { "node": ">=24" },
  "devDependencies": {
    "@types/node": "^24.0.0",
    "typescript": "5.9.3",
    "vitest": "5.1.2"
  }
}
EOF

cat > pnpm-workspace.yaml <<'EOF'
packages:
  - apps/*
  - packages/*
EOF

cat > tsconfig.base.json <<'EOF'
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "declaration": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "types": ["node"]
  }
}
EOF

cat > go.work <<'EOF'
go 1.27

use ./apps/api-go
EOF

cat > .gitignore <<'EOF'
node_modules
dist
.turbo
.nx
.moon/cache
.moon/docker
test-results
playwright-report
*.sqlite
out/
EOF

# ---------- contracts ----------
cat > packages/contracts/spec/openapi.yaml <<'EOF'
openapi: 3.1.0
info:
  title: Quake Watch API
  version: 0.1.0
  description: Tooling spike contract. Quakes (public), login, watch areas (bearer).
  contact: { name: rnb-stack, url: https://example.com/contact }
servers:
  - url: http://127.0.0.1:56501
    description: Local
tags:
  - name: quakes
    description: Quake data
  - name: areas
    description: Watch areas
  - name: auth
    description: Login
paths:
  /quakes:
    get:
      operationId: listQuakes
      tags: [quakes]
      summary: List recent quakes
      description: Up to 50 quakes, newest first, optionally above a magnitude.
      parameters:
        - name: minMag
          in: query
          required: false
          description: Minimum magnitude.
          schema: { type: number, format: double, minimum: 0, maximum: 10 }
      responses:
        "200":
          description: Quakes
          content:
            application/json:
              schema: { type: array, items: { $ref: "#/components/schemas/Quake" } }
        "400":
          description: Bad query
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
  /login:
    post:
      operationId: login
      tags: [auth]
      summary: Log in
      description: Exchanges email and password for a bearer token.
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: "#/components/schemas/LoginInput" }
      responses:
        "200":
          description: Token
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Token" }
        "400":
          description: Bad body
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
        "401":
          description: Wrong credentials
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
  /areas:
    get:
      operationId: listAreas
      tags: [areas]
      summary: List watch areas
      description: Watch areas of the signed-in user.
      security: [{ bearerAuth: [] }]
      responses:
        "200":
          description: Areas
          content:
            application/json:
              schema: { type: array, items: { $ref: "#/components/schemas/Area" } }
        "401":
          description: Missing or bad token
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
    post:
      operationId: addArea
      tags: [areas]
      summary: Add a watch area
      description: Creates a watch area.
      security: [{ bearerAuth: [] }]
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: "#/components/schemas/AreaInput" }
      responses:
        "201":
          description: Created
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Area" }
        "400":
          description: Validation failed
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
        "401":
          description: Missing or bad token
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
components:
  securitySchemes:
    bearerAuth: { type: http, scheme: bearer }
  schemas:
    Error:
      type: object
      required: [error]
      properties: { error: { type: string, description: Message } }
    Quake:
      type: object
      required: [id, place, mag, lat, lon, time]
      properties:
        id: { type: string }
        place: { type: string }
        mag: { type: number, format: double }
        lat: { type: number, format: double }
        lon: { type: number, format: double }
        time: { type: integer, format: int64, description: Unix ms }
    LoginInput:
      type: object
      required: [email, password]
      properties:
        email: { type: string }
        password: { type: string }
    Token:
      type: object
      required: [token]
      properties: { token: { type: string } }
    AreaInput:
      type: object
      required: [name, lat, lon, radiusKm, minMagnitude]
      properties:
        name: { type: string, minLength: 1, maxLength: 80 }
        lat: { type: number, format: double, minimum: -90, maximum: 90 }
        lon: { type: number, format: double, minimum: -180, maximum: 180 }
        radiusKm: { type: number, format: double, minimum: 1, maximum: 500 }
        minMagnitude: { type: number, format: double, minimum: 0, maximum: 10 }
    Area:
      allOf:
        - $ref: "#/components/schemas/AreaInput"
        - type: object
          required: [id]
          properties: { id: { type: string } }
EOF

cat > packages/contracts/package.json <<'EOF'
{
  "name": "@rnb/contracts",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "scripts": {
    "generate": "openapi-typescript spec/openapi.yaml -o src/schema.ts",
    "build": "pnpm generate && tsc -p tsconfig.json",
    "test": "node --test test/*.test.mjs"
  },
  "devDependencies": { "openapi-typescript": "7.13.0" }
}
EOF
cat > packages/contracts/tsconfig.json <<'EOF'
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"] }
EOF
cat > packages/contracts/src/index.ts <<'EOF'
import type { components, paths } from './schema.js';
export type { components, paths };
export type Quake = components['schemas']['Quake'];
export type Area = components['schemas']['Area'];
export type AreaInput = components['schemas']['AreaInput'];
EOF
mkdir -p packages/contracts/test
cat > packages/contracts/test/spec.test.mjs <<'EOF'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('spec is OpenAPI 3.1 and lists 3 paths', () => {
  const t = readFileSync(new URL('../spec/openapi.yaml', import.meta.url), 'utf8');
  assert.match(t, /^openapi: 3\.1\.0/m);
  assert.equal((t.match(/^ {2}\/\w+:/gm) ?? []).length, 3);
});
EOF

# ---------- db ----------
cat > packages/db/package.json <<'EOF'
{
  "name": "@rnb/db",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "scripts": { "build": "tsc -p tsconfig.json", "test": "vitest run" },
  "dependencies": { "@rnb/contracts": "workspace:*", "mongodb": "7.10.1" }
}
EOF
cat > packages/db/tsconfig.json <<'EOF'
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"], "exclude": ["src/**/*.test.ts"] }
EOF
cat > packages/db/src/index.ts <<'EOF'
import type { Area, AreaInput, Quake } from '@rnb/contracts';
import { SqliteRepo } from './sqlite.js';
import { MongoRepo } from './mongo.js';

export interface Repo {
  listQuakes(minMag: number): Promise<Quake[]>;
  insertQuake(q: Quake): Promise<void>;
  listAreas(): Promise<Area[]>;
  addArea(a: AreaInput): Promise<Area>;
  close(): Promise<void>;
}

export async function createRepo(type: 'sqlite' | 'mongodb', url: string, dbName = 'quakes'): Promise<Repo> {
  return type === 'sqlite' ? new SqliteRepo(url) : MongoRepo.connect(url, dbName);
}
export { SqliteRepo, MongoRepo };
EOF
cat > packages/db/src/sqlite.ts <<'EOF'
import { DatabaseSync } from 'node:sqlite';
import type { Area, AreaInput, Quake } from '@rnb/contracts';
import type { Repo } from './index.js';

export class SqliteRepo implements Repo {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`CREATE TABLE IF NOT EXISTS quakes(id TEXT PRIMARY KEY, place TEXT, mag REAL, lat REAL, lon REAL, time INTEGER);
      CREATE TABLE IF NOT EXISTS areas(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, lat REAL, lon REAL, radius_km REAL, min_magnitude REAL);`);
  }
  async listQuakes(minMag: number): Promise<Quake[]> {
    return this.db.prepare('SELECT id, place, mag, lat, lon, time FROM quakes WHERE mag >= ? ORDER BY time DESC LIMIT 50').all(minMag) as unknown as Quake[];
  }
  async insertQuake(q: Quake): Promise<void> {
    this.db.prepare('INSERT INTO quakes(id,place,mag,lat,lon,time) VALUES (?,?,?,?,?,?)').run(q.id, q.place, q.mag, q.lat, q.lon, q.time);
  }
  async listAreas(): Promise<Area[]> {
    const rows = this.db.prepare('SELECT * FROM areas ORDER BY id').all() as Array<Record<string, number | string>>;
    return rows.map((r) => ({ id: String(r.id), name: String(r.name), lat: Number(r.lat), lon: Number(r.lon), radiusKm: Number(r.radius_km), minMagnitude: Number(r.min_magnitude) }));
  }
  async addArea(a: AreaInput): Promise<Area> {
    const r = this.db.prepare('INSERT INTO areas(name,lat,lon,radius_km,min_magnitude) VALUES (?,?,?,?,?)').run(a.name, a.lat, a.lon, a.radiusKm, a.minMagnitude);
    return { id: String(r.lastInsertRowid), ...a };
  }
  async close(): Promise<void> { this.db.close(); }
}
EOF
cat > packages/db/src/mongo.ts <<'EOF'
import { MongoClient, type Collection, type Db } from 'mongodb';
import type { Area, AreaInput, Quake } from '@rnb/contracts';
import type { Repo } from './index.js';

export class MongoRepo implements Repo {
  private quakes: Collection<Quake>;
  private areas: Collection<Area>;
  private constructor(private client: MongoClient, db: Db) {
    this.quakes = db.collection<Quake>('quakes');
    this.areas = db.collection<Area>('areas');
  }
  static async connect(url: string, dbName: string): Promise<MongoRepo> {
    const client = await new MongoClient(url, { directConnection: true }).connect();
    return new MongoRepo(client, client.db(dbName));
  }
  async listQuakes(minMag: number): Promise<Quake[]> {
    return this.quakes.find({ mag: { $gte: minMag } }, { projection: { _id: 0 } }).sort({ time: -1 }).limit(50).toArray();
  }
  async insertQuake(q: Quake): Promise<void> { await this.quakes.insertOne({ ...q }); }
  async listAreas(): Promise<Area[]> {
    return this.areas.find({}, { projection: { _id: 0 } }).sort({ seq: 1 } as never).toArray();
  }
  async addArea(a: AreaInput): Promise<Area> {
    const id = String((await this.areas.countDocuments()) + 1);
    const doc: Area = { id, ...a };
    await this.areas.insertOne({ ...doc });
    return doc;
  }
  async close(): Promise<void> { await this.client.close(); }
}
EOF

# ---------- api ----------
cat > apps/api/package.json <<'EOF'
{
  "name": "@rnb/api",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "test:jest": "NODE_OPTIONS=--experimental-vm-modules jest",
    "start": "node dist/main.js"
  },
  "dependencies": {
    "@hono/node-server": "2.1.13",
    "@rnb/contracts": "workspace:*",
    "@rnb/db": "workspace:*",
    "hono": "5.0.3"
  },
  "devDependencies": {
    "@testcontainers/mongodb": "12.2.3",
    "@types/jest": "^30.0.0",
    "jest": "30.5.2",
    "ts-jest": "29.4.15",
    "testcontainers": "12.2.3"
  }
}
EOF
cat > apps/api/tsconfig.json <<'EOF'
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"] }
EOF
cat > apps/api/src/app.ts <<'EOF'
import { Hono } from 'hono';
import type { AreaInput } from '@rnb/contracts';
import type { Repo } from '@rnb/db';

const TOKEN = 'demo-token';
const num = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

export function validateArea(b: unknown): AreaInput | null {
  const a = b as Partial<AreaInput> | null;
  if (!a || typeof a !== 'object') return null;
  if (typeof a.name !== 'string' || a.name.length < 1 || a.name.length > 80) return null;
  if (!num(a.lat, -90, 90) || !num(a.lon, -180, 180) || !num(a.radiusKm, 1, 500) || !num(a.minMagnitude, 0, 10)) return null;
  return { name: a.name, lat: a.lat as number, lon: a.lon as number, radiusKm: a.radiusKm as number, minMagnitude: a.minMagnitude as number };
}

export function buildApp(repo: Repo) {
  const app = new Hono();
  app.get('/quakes', async (c) => {
    const raw = c.req.query('minMag');
    const minMag = raw === undefined ? 0 : Number(raw);
    if (raw !== undefined && (raw === '' || !Number.isFinite(minMag) || minMag < 0 || minMag > 10)) return c.json({ error: 'minMag must be 0..10' }, 400);
    return c.json(await repo.listQuakes(minMag));
  });
  app.post('/login', async (c) => {
    const b = await c.req.json().catch(() => null) as { email?: unknown; password?: unknown } | null;
    if (!b || typeof b.email !== 'string' || typeof b.password !== 'string') return c.json({ error: 'email and password required' }, 400);
    if (b.password !== 'demo') return c.json({ error: 'wrong credentials' }, 401);
    return c.json({ token: TOKEN });
  });
  const auth = async (c: import('hono').Context, next: () => Promise<void>) => {
    if (c.req.header('authorization') !== `Bearer ${TOKEN}`) return c.json({ error: 'unauthorized' }, 401);
    await next();
  };
  app.get('/areas', auth, async (c) => c.json(await repo.listAreas()));
  app.post('/areas', auth, async (c) => {
    const a = validateArea(await c.req.json().catch(() => null));
    if (!a) return c.json({ error: 'invalid area' }, 400);
    return c.json(await repo.addArea(a), 201);
  });
  return app;
}
EOF
cat > apps/api/src/main.ts <<'EOF'
import { serve } from '@hono/node-server';
import { createRepo } from '@rnb/db';
import { buildApp } from './app.js';

const type = (process.env.DB_TYPE ?? 'sqlite') as 'sqlite' | 'mongodb';
const repo = await createRepo(type, process.env.DB_URL ?? (type === 'sqlite' ? 'api.sqlite' : 'mongodb://127.0.0.1:27017'));
serve({ fetch: buildApp(repo).fetch, port: Number(process.env.PORT ?? 56501), hostname: '127.0.0.1' });
EOF
cat > apps/api/test/repo.ts <<'EOF'
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRepo, type Repo } from '@rnb/db';

let n = 0;
export async function freshRepo(): Promise<Repo> {
  if ((process.env.DB_TYPE ?? 'sqlite') === 'mongodb') {
    return createRepo('mongodb', process.env.MONGO_URL as string, `t${process.pid}_${Date.now()}_${n++}`);
  }
  return createRepo('sqlite', join(mkdtempSync(join(tmpdir(), 'rnb-')), 'test.sqlite'));
}
EOF
cat > apps/api/test/api.test.ts <<'EOF'
import { buildApp } from '../src/app.js';
import { freshRepo } from './repo.js';
import type { Repo } from '@rnb/db';

let repo: Repo;
let app: ReturnType<typeof buildApp>;
const H = { authorization: 'Bearer demo-token', 'content-type': 'application/json' };
const area = { name: 'Tokyo', lat: 35.6, lon: 139.7, radiusKm: 100, minMagnitude: 4 };
const post = (path: string, body: unknown, headers: Record<string, string> = H) =>
  app.request(path, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });

beforeEach(async () => {
  repo = await freshRepo();
  app = buildApp(repo);
});
afterEach(async () => { await repo.close(); });

const q = (id: string, mag: number, time: number) => ({ id, place: `P${id}`, mag, lat: 1, lon: 2, time });

describe('GET /quakes', () => {
  it('returns an empty list', async () => { const r = await app.request('/quakes'); expect(r.status).toBe(200); expect(await r.json()).toEqual([]); });
  it('returns a seeded quake', async () => { await repo.insertQuake(q('a', 5, 1)); expect(await (await app.request('/quakes')).json()).toEqual([q('a', 5, 1)]); });
  it('sorts newest first', async () => { await repo.insertQuake(q('a', 5, 1)); await repo.insertQuake(q('b', 5, 2)); const j = await (await app.request('/quakes')).json() as Array<{ id: string }>; expect(j.map((x) => x.id)).toEqual(['b', 'a']); });
  it('filters by minMag', async () => { await repo.insertQuake(q('a', 3, 1)); await repo.insertQuake(q('b', 6, 2)); const j = await (await app.request('/quakes?minMag=4')).json() as unknown[]; expect(j).toHaveLength(1); });
  it('caps at 50', async () => { for (let i = 0; i < 55; i++) await repo.insertQuake(q(`k${i}`, 5, i)); expect(await (await app.request('/quakes')).json()).toHaveLength(50); });
  it('rejects minMag=abc', async () => { expect((await app.request('/quakes?minMag=abc')).status).toBe(400); });
  it('rejects minMag=11', async () => { expect((await app.request('/quakes?minMag=11')).status).toBe(400); });
  it('rejects minMag=-1', async () => { expect((await app.request('/quakes?minMag=-1')).status).toBe(400); });
});

describe('POST /login', () => {
  it('returns a token', async () => { const r = await post('/login', { email: 'a@b.c', password: 'demo' }, { 'content-type': 'application/json' }); expect(r.status).toBe(200); expect(await r.json()).toEqual({ token: 'demo-token' }); });
  it('401 on wrong password', async () => { expect((await post('/login', { email: 'a@b.c', password: 'x' })).status).toBe(401); });
  it('400 on missing email', async () => { expect((await post('/login', { password: 'demo' })).status).toBe(400); });
  it('400 on bad json', async () => { expect((await post('/login', '{nope')).status).toBe(400); });
});

describe('/areas', () => {
  it('401 without token', async () => { expect((await app.request('/areas')).status).toBe(401); });
  it('401 with wrong token', async () => { expect((await app.request('/areas', { headers: { authorization: 'Bearer x' } })).status).toBe(401); });
  it('lists nothing at first', async () => { expect(await (await app.request('/areas', { headers: H })).json()).toEqual([]); });
  it('creates an area', async () => { const r = await post('/areas', area); expect(r.status).toBe(201); expect(await r.json()).toMatchObject(area); });
  it('lists the created area', async () => { await post('/areas', area); const j = await (await app.request('/areas', { headers: H })).json() as unknown[]; expect(j).toHaveLength(1); });
  it('400 on empty name', async () => { expect((await post('/areas', { ...area, name: '' })).status).toBe(400); });
  it('400 on lat 200', async () => { expect((await post('/areas', { ...area, lat: 200 })).status).toBe(400); });
  it('400 on missing field', async () => { const { radiusKm: _r, ...rest } = area; expect((await post('/areas', rest)).status).toBe(400); });
});
EOF
cat > apps/api/vitest.config.ts <<'EOF'
import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { globals: true, include: ['test/**/*.test.ts'], globalSetup: ['./test/global-setup.ts'], testTimeout: 30000, hookTimeout: 120000 },
});
EOF
cat > apps/api/test/global-setup.ts <<'EOF'
// Starts one Mongo replica-set container when DB_TYPE=mongodb. Fixed name and host port (parallel-run rules).
import { MongoDBContainer, type StartedMongoDBContainer } from '@testcontainers/mongodb';

let c: StartedMongoDBContainer | undefined;
export async function setup() {
  if (process.env.DB_TYPE !== 'mongodb') return;
  c = await new MongoDBContainer('mongo:7').withName('tool-mongo-ts').withExposedPorts({ container: 27017, host: 56520 }).start();
  process.env.MONGO_URL = c.getConnectionString();
}
export async function teardown() { await c?.stop(); }
EOF
cat > apps/api/jest.config.cjs <<'EOF'
module.exports = {
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: { '^.+\\.ts$': ['ts-jest', { useESM: true, diagnostics: false, tsconfig: { module: 'ESNext', moduleResolution: 'Bundler', target: 'ES2023', esModuleInterop: true, skipLibCheck: true } }] },
  testMatch: ['<rootDir>/test/**/*.test.ts'],
  globalSetup: '<rootDir>/test/jest-global-setup.mjs',
  globalTeardown: '<rootDir>/test/jest-global-teardown.mjs',
  testTimeout: 30000,
};
EOF
cat > apps/api/test/jest-global-setup.mjs <<'EOF'
import { MongoDBContainer } from '@testcontainers/mongodb';
export default async function () {
  if (process.env.DB_TYPE !== 'mongodb') return;
  const c = await new MongoDBContainer('mongo:7').withName('tool-mongo-ts').withExposedPorts({ container: 27017, host: 56520 }).start();
  process.env.MONGO_URL = c.getConnectionString();
  globalThis.__MONGO__ = c;
}
EOF
cat > apps/api/test/jest-global-teardown.mjs <<'EOF'
export default async function () { await globalThis.__MONGO__?.stop(); }
EOF

# ---------- worker ----------
cat > apps/worker/package.json <<'EOF'
{
  "name": "@rnb/worker",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "build": "tsc -p tsconfig.json", "test": "vitest run", "start": "node dist/main.js" },
  "dependencies": { "@rnb/contracts": "workspace:*", "@rnb/db": "workspace:*" }
}
EOF
cat > apps/worker/tsconfig.json <<'EOF'
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"], "exclude": ["src/**/*.test.ts"] }
EOF
cat > apps/worker/src/match.ts <<'EOF'
import type { Quake } from '@rnb/contracts';
import type { Repo } from '@rnb/db';

const rad = (d: number) => (d * Math.PI) / 180;
export function distKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
/** The one job: which watch areas does this quake hit? */
export async function matchQuake(repo: Repo, q: Quake): Promise<string[]> {
  return (await repo.listAreas()).filter((a) => q.mag >= a.minMagnitude && distKm(a, q) <= a.radiusKm).map((a) => a.id);
}
EOF
cat > apps/worker/src/main.ts <<'EOF'
import { createRepo } from '@rnb/db';
import { matchQuake } from './match.js';
const repo = await createRepo('sqlite', process.env.DB_URL ?? 'worker.sqlite');
console.log(await matchQuake(repo, { id: 'x', place: 'p', mag: 5, lat: 0, lon: 0, time: 0 }));
await repo.close();
EOF
cat > apps/worker/test/match.test.ts <<'EOF'
import { describe, it, expect } from 'vitest';
import { matchQuake } from '../src/match.js';
import { createRepo } from '@rnb/db';

describe('matchQuake', () => {
  it('matches an area in range and above magnitude', async () => {
    const repo = await createRepo('sqlite', ':memory:');
    await repo.addArea({ name: 'A', lat: 0, lon: 0, radiusKm: 50, minMagnitude: 4 });
    expect(await matchQuake(repo, { id: 'q', place: 'p', mag: 5, lat: 0.1, lon: 0.1, time: 1 })).toEqual(['1']);
    expect(await matchQuake(repo, { id: 'q', place: 'p', mag: 3, lat: 0.1, lon: 0.1, time: 1 })).toEqual([]);
  });
});
EOF

# ---------- mcp ----------
cat > apps/mcp/package.json <<'EOF'
{
  "name": "@rnb/mcp",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "build": "tsc -p tsconfig.json", "test": "vitest run --passWithNoTests", "start": "node dist/main.js" },
  "dependencies": { "@modelcontextprotocol/server": "2.6.0", "@rnb/contracts": "workspace:*", "@rnb/db": "workspace:*", "zod": "4.6.7" }
}
EOF
cat > apps/mcp/tsconfig.json <<'EOF'
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"], "exclude": ["src/**/*.test.ts"] }
EOF
cat > apps/mcp/src/main.ts <<'EOF'
import * as z from 'zod/v4';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createRepo } from '@rnb/db';

const repo = await createRepo('sqlite', process.env.DB_URL ?? 'mcp.sqlite');
const server = new McpServer({ name: 'quake-watch', version: '0.1.0' });
server.registerTool('quakes_list', {
  description: 'List recent quakes with magnitude >= minMag',
  inputSchema: z.object({ minMag: z.number().min(0).max(10).default(0) }),
}, async ({ minMag }) => ({ content: [{ type: 'text', text: JSON.stringify(await repo.listQuakes(minMag)) }] }));
await server.connect(new StdioServerTransport());
EOF

# ---------- api-go ----------
cat > apps/api-go/package.json <<'EOF'
{
  "name": "@rnb/api-go",
  "version": "0.0.0",
  "private": true,
  "scripts": {
    "generate": "go generate ./...",
    "build": "go generate ./... && go build -o bin/api ./cmd/api",
    "test": "go test ./..."
  }
}
EOF
echo "ok base files"
