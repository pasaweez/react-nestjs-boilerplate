import { Migration } from '@mikro-orm/migrations-mongodb';

export class Migration20261219140004 extends Migration {

  override name = 'Migration20261219140004';

  async up(): Promise<void> {
    await this.getCollection("alerts").updateMany({ sentAt: { $exists: false } }, { $set: { sentAt: new Date() } }, { session: this.ctx });
    // Mongo has no column default: new-document defaults live in app code or a $jsonSchema validator.
  }

  override async down(): Promise<void> {
    // nothing to undo: the backfill is harmless
  }

}
