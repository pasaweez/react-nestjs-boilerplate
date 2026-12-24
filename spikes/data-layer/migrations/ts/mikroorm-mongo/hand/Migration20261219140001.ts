import { Migration } from '@mikro-orm/migrations-mongodb';

export class Migration20261219140001 extends Migration {

  override name = 'Migration20261219140001';

  async up(): Promise<void> {
    const db = this.getDb(); const session = this.ctx;
    for (const c of ["users", "watch_areas", "quakes", "alerts"]) await db.createCollection(c, { session });
    await db.collection("users").createIndex({ email: 1 }, { unique: true, session });
    await db.collection("watch_areas").createIndex({ user: 1 }, { session });
    await db.collection("quakes").createIndex({ time: 1 }, { session });
    await db.collection("quakes").createIndex({ mag: 1 }, { session });
    await db.collection("alerts").createIndex({ area: 1 }, { session });
  }

  override async down(): Promise<void> {
    const db = this.getDb();
    for (const c of ["users", "watch_areas", "quakes", "alerts"]) await db.dropCollection(c, { session: this.ctx });
  }

}
