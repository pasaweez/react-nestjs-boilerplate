import { Migration } from '@mikro-orm/migrations';

export class Migration20261219143144 extends Migration {

  override name = 'Migration20261219143144';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`quakes\` add column \`depth_km\` double null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`quakes\` drop column \`depth_km\`;`);
  }

}
