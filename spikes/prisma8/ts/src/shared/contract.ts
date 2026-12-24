// ONE contract suite per language. Same assertions for every candidate and every DB.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { DuplicateEmailError, type Candidate, type DataLayer, type DbType, type Quake } from "./domain.js";
import { newId } from "./env.js";

const day = 24 * 3600 * 1000;
const mkQuake = (over: Partial<Quake> = {}): Quake => ({
  id: `us${newId().slice(0, 10)}`, mag: 4.5, place: "10km N of Somewhere", time: new Date(Date.now() - 3600_000),
  lat: 35.1, lon: 139.2, ...over,
});

export function runContract(cand: Candidate, db: DbType) {
  describe(`${cand.name} on ${db}`, () => {
    let dl: DataLayer;
    before(async () => { await cand.setup(db); dl = await cand.open(db); });
    after(async () => { await dl.close(); });

    it("creates a user with a string id and createdAt", async () => {
      const u = await dl.users.create(`a-${newId()}@x.io`);
      assert.equal(typeof u.id, "string");
      assert.match(u.id, /^[0-9a-f]{24}$/);
      assert.ok(u.createdAt instanceof Date);
      const got = await dl.users.getById(u.id);
      assert.equal(got?.email, u.email);
      assert.equal(typeof got?.id, "string");
      assert.equal(await dl.users.getById(newId()), null);
    });

    it("maps a unique email violation to DuplicateEmailError", async () => {
      const email = `dup-${newId()}@x.io`;
      await dl.users.create(email);
      await assert.rejects(() => dl.users.create(email), (e: unknown) => e instanceof DuplicateEmailError && e.email === email);
    });

    it("creates areas and lists them by user", async () => {
      const u = await dl.users.create(`b-${newId()}@x.io`);
      const other = await dl.users.create(`c-${newId()}@x.io`);
      for (let i = 0; i < 3; i++)
        await dl.areas.create({ userId: u.id, name: `area${i}`, lat: 1 + i, lon: 2, radiusKm: 50, minMagnitude: 2.5 });
      await dl.areas.create({ userId: other.id, name: "x", lat: 0, lon: 0, radiusKm: 1, minMagnitude: 1 });
      const list = await dl.areas.listByUser(u.id);
      assert.equal(list.length, 3);
      assert.ok(list.every((a) => a.userId === u.id && typeof a.id === "string" && typeof a.userId === "string"));
      assert.deepEqual(list.map((a) => a.name).sort(), ["area0", "area1", "area2"]);
      assert.equal(list[0]!.radiusKm, 50);
    });

    it("upserts a quake by USGS id idempotently", async () => {
      const q = mkQuake({ mag: 3.1 });
      await dl.quakes.upsert(q);
      await dl.quakes.upsert(q);
      await dl.quakes.upsert({ ...q, mag: 3.4, place: "changed" });
      const hits = (await dl.quakes.listRecent(new Date(Date.now() - day), 0, 1000)).filter((x) => x.id === q.id);
      assert.equal(hits.length, 1);
      assert.equal(hits[0]!.mag, 3.4);
      assert.equal(hits[0]!.place, "changed");
      assert.equal(hits[0]!.time.getTime(), q.time.getTime());
    });

    it("lists quakes in the last 24h with mag >= X, newest first, limited", async () => {
      const base = Date.now();
      const qs = [
        mkQuake({ mag: 5.5, time: new Date(base - 1 * 3600_000) }),
        mkQuake({ mag: 2.0, time: new Date(base - 2 * 3600_000) }),
        mkQuake({ mag: 6.2, time: new Date(base - 3 * 3600_000) }),
        mkQuake({ mag: 7.0, time: new Date(base - 30 * 3600_000) }), // too old
      ];
      for (const q of qs) await dl.quakes.insert(q);
      const since = new Date(base - day);
      const got = (await dl.quakes.listRecent(since, 5.0, 1000)).filter((x) => qs.some((q) => q.id === x.id));
      assert.deepEqual(got.map((x) => x.id), [qs[0]!.id, qs[2]!.id]);
      const all = await dl.quakes.listRecent(since, 5.0, 1000);
      for (let i = 1; i < all.length; i++) assert.ok(all[i - 1]!.time >= all[i]!.time);
      const lim = await dl.quakes.listRecent(since, 0, 1);
      assert.equal(lim.length, 1);
    });

    it("creates alerts for an area and lists them", async () => {
      const u = await dl.users.create(`al-${newId()}@x.io`);
      const a = await dl.areas.create({ userId: u.id, name: "al", lat: 1, lon: 1, radiusKm: 5, minMagnitude: 3 });
      const q = mkQuake({ mag: 6 }); await dl.quakes.insert(q);
      const al = await dl.alerts.create({ areaId: a.id, quakeId: q.id, sentAt: new Date() });
      const list = await dl.alerts.listByArea(a.id);
      assert.equal(list.length, 1);
      assert.equal(list[0]!.id, al.id);
      assert.equal(list[0]!.quakeId, q.id);
      assert.equal(typeof list[0]!.areaId, "string");
    });

    it("transaction commits user + area together", async () => {
      const email = `tx-${newId()}@x.io`;
      const r = await dl.transaction(async (t) => {
        const u = await t.users.create(email);
        const a = await t.areas.create({ userId: u.id, name: "tx", lat: 1, lon: 1, radiusKm: 5, minMagnitude: 3 });
        return { u, a };
      });
      assert.equal((await dl.users.getById(r.u.id))?.email, email);
      assert.equal((await dl.areas.listByUser(r.u.id)).length, 1);
    });

    it("transaction rolls back user + area when fn throws", async () => {
      const email = `rb-${newId()}@x.io`;
      const uid = newId();
      await assert.rejects(() =>
        dl.transaction(async (t) => {
          const u = await t.users.create(email, uid);
          await t.areas.create({ userId: u.id, name: "rb", lat: 1, lon: 1, radiusKm: 5, minMagnitude: 3 });
          throw new Error("boom");
        }), /boom/);
      assert.equal(await dl.users.getById(uid), null);
      assert.equal((await dl.areas.listByUser(uid)).length, 0);
      // email is free again
      await dl.users.create(email);
    });

    it("duplicate email inside a transaction is still DuplicateEmailError and rolls back", async () => {
      const email = `dt-${newId()}@x.io`;
      await dl.users.create(email);
      await assert.rejects(() => dl.transaction(async (t) => {
        await t.users.create(email);
      }), (e: unknown) => e instanceof DuplicateEmailError);
    });
  });
}
