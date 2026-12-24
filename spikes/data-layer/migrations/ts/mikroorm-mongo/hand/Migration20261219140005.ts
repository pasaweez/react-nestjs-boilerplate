import { Migration } from '@mikro-orm/migrations-mongodb';

export class Migration20261219140005 extends Migration {

  override name = 'Migration20261219140005';

  async up(): Promise<void> {
    await this.getCollection("watch_areas").updateMany({}, { $unset: { minMagnitude: "" } }, { session: this.ctx });
  }

  override async down(): Promise<void> {
    // the values are gone; restore the field with the old constant 4.5 (loses any other value)
    await this.getCollection("watch_areas").updateMany({}, { $set: { minMagnitude: 4.5 } }, { session: this.ctx });
  }

}
