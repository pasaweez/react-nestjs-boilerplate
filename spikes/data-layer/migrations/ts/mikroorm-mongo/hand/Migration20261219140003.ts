import { Migration } from '@mikro-orm/migrations-mongodb';

export class Migration20261219140003 extends Migration {

  override name = 'Migration20261219140003';

  async up(): Promise<void> {
    await this.getCollection("watch_areas").updateMany({}, { $rename: { name: "label" } }, { session: this.ctx });
  }

  override async down(): Promise<void> {
    await this.getCollection("watch_areas").updateMany({}, { $rename: { label: "name" } }, { session: this.ctx });
  }

}
