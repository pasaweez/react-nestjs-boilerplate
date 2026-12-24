import { Migration } from '@mikro-orm/migrations';

export class Migration20261219143207 extends Migration {

  override name = 'Migration20261219143207';

  override up(): void | Promise<void> {
    this.addSql(`pragma foreign_keys = off;`);
    this.addSql(`create table \`alerts__temp_alter\` (\`id\` text not null primary key, \`area_id\` text not null, \`quake_id\` text not null, \`sent_at\` datetime not null default current_timestamp, constraint \`alerts_area_id_foreign\` foreign key (\`area_id\`) references \`watch_areas\` (\`id\`));`);
    this.addSql(`insert into \`alerts__temp_alter\` (\`id\`, \`area_id\`, \`quake_id\`, \`sent_at\`) select \`id\`, \`area_id\`, \`quake_id\`, \`sent_at\` from \`alerts\`;`);
    this.addSql(`drop table \`alerts\`;`);
    this.addSql(`alter table \`alerts__temp_alter\` rename to \`alerts\`;`);
    this.addSql(`create index \`alerts_area_id_index\` on \`alerts\` (\`area_id\`);`);
    this.addSql(`pragma foreign_keys = on;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`pragma foreign_keys = off;`);
    this.addSql(`create table \`alerts__temp_alter\` (\`area_id\` text not null, \`id\` text not null primary key, \`quake_id\` text not null, \`sent_at\` datetime not null, constraint \`alerts_area_id_foreign\` foreign key (\`area_id\`) references \`watch_areas\` (\`id\`));`);
    this.addSql(`insert into \`alerts__temp_alter\` (\`area_id\`, \`id\`, \`quake_id\`, \`sent_at\`) select \`area_id\`, \`id\`, \`quake_id\`, \`sent_at\` from \`alerts\`;`);
    this.addSql(`drop table \`alerts\`;`);
    this.addSql(`alter table \`alerts__temp_alter\` rename to \`alerts\`;`);
    this.addSql(`create index \`alerts_area_id_index\` on \`alerts\` (\`area_id\`);`);
    this.addSql(`pragma foreign_keys = on;`);
  }

}
