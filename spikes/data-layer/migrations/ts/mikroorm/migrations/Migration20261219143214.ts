import { Migration } from '@mikro-orm/migrations';

export class Migration20261219143214 extends Migration {

  override name = 'Migration20261219143214';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`watch_areas\` drop column \`min_magnitude\`;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`watch_areas\` add column \`min_magnitude\` double not null;`);
  }

}
