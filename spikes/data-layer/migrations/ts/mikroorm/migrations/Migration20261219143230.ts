import { Migration } from '@mikro-orm/migrations';

export class Migration20261219143230 extends Migration {

  override name = 'Migration20261219143230';

  override up(): void | Promise<void> {
    this.addSql(`pragma foreign_keys = off;`);
    this.addSql(`create table \`watch_areas__temp_alter\` (\`id\` text not null primary key, \`user_id\` text not null, \`label\` text not null, \`lat\` double not null, \`lon\` double not null, \`radius_km\` double not null default 50, constraint \`watch_areas_user_id_foreign\` foreign key (\`user_id\`) references \`users\` (\`id\`));`);
    this.addSql(`insert into \`watch_areas__temp_alter\` (\`id\`, \`user_id\`, \`label\`, \`lat\`, \`lon\`, \`radius_km\`) select \`id\`, \`user_id\`, \`label\`, \`lat\`, \`lon\`, \`radius_km\` from \`watch_areas\`;`);
    this.addSql(`drop table \`watch_areas\`;`);
    this.addSql(`alter table \`watch_areas__temp_alter\` rename to \`watch_areas\`;`);
    this.addSql(`create index \`watch_areas_user_id\` on \`watch_areas\` (\`user_id\`);`);
    this.addSql(`pragma foreign_keys = on;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`pragma foreign_keys = off;`);
    this.addSql(`create table \`watch_areas__temp_alter\` (\`id\` text not null primary key, \`label\` text not null, \`lat\` double not null, \`lon\` double not null, \`min_magnitude\` double not null, \`radius_km\` double not null, \`user_id\` text not null, constraint \`watch_areas_user_id_foreign\` foreign key (\`user_id\`) references \`users\` (\`id\`));`);
    this.addSql(`insert into \`watch_areas__temp_alter\` (\`id\`, \`label\`, \`lat\`, \`lon\`, \`radius_km\`, \`user_id\`) select \`id\`, \`label\`, \`lat\`, \`lon\`, \`radius_km\`, \`user_id\` from \`watch_areas\`;`);
    this.addSql(`drop table \`watch_areas\`;`);
    this.addSql(`alter table \`watch_areas__temp_alter\` rename to \`watch_areas\`;`);
    this.addSql(`create index \`watch_areas_user_id\` on \`watch_areas\` (\`user_id\`);`);
    this.addSql(`pragma foreign_keys = on;`);
  }

}
