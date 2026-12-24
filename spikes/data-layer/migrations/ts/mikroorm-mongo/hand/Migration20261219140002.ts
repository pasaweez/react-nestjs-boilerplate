import { Migration } from '@mikro-orm/migrations-mongodb';

export class Migration20261219140002 extends Migration {

  override name = 'Migration20261219140002';

  async up(): Promise<void> {
    // add nullable Quake.depthKm: schemaless, nothing to do (explicit no-op keeps the history complete)
  }

  override async down(): Promise<void> {
    await this.getCollection("quakes").updateMany({}, { $unset: { depthKm: "" } }, { session: this.ctx });
  }

}
