import { Migration } from '@mikro-orm/migrations';

export class Migration20261219143156 extends Migration {

  override name = 'Migration20261219143156';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`watch_areas\` rename column \`name\` to \`label\`;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`watch_areas\` rename column \`label\` to \`name\`;`);
  }

}
