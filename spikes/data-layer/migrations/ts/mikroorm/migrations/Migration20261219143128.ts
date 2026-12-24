import { Migration } from '@mikro-orm/migrations';

export class Migration20261219143128 extends Migration {

  override name = 'Migration20261219143128';

  override up(): void | Promise<void> {
    this.addSql(`create table \`quakes\` (\`id\` text not null primary key, \`mag\` double not null, \`place\` text not null, \`time\` datetime not null, \`lat\` double not null, \`lon\` double not null);`);
    this.addSql(`create index \`quakes_time_index\` on \`quakes\` (\`time\`);`);
    this.addSql(`create index \`quakes_mag_index\` on \`quakes\` (\`mag\`);`);

    this.addSql(`create table \`users\` (\`id\` text not null primary key, \`email\` text not null, \`created_at\` datetime not null);`);
    this.addSql(`create unique index \`users_email_unique\` on \`users\` (\`email\`);`);

    this.addSql(`create table \`watch_areas\` (\`id\` text not null primary key, \`user_id\` text not null, \`name\` text not null, \`lat\` double not null, \`lon\` double not null, \`radius_km\` double not null, \`min_magnitude\` double not null, constraint \`watch_areas_user_id_foreign\` foreign key (\`user_id\`) references \`users\` (\`id\`));`);
    this.addSql(`create index \`watch_areas_user_id\` on \`watch_areas\` (\`user_id\`);`);

    this.addSql(`create table \`alerts\` (\`id\` text not null primary key, \`area_id\` text not null, \`quake_id\` text not null, \`sent_at\` datetime not null, constraint \`alerts_area_id_foreign\` foreign key (\`area_id\`) references \`watch_areas\` (\`id\`));`);
    this.addSql(`create index \`alerts_area_id_index\` on \`alerts\` (\`area_id\`);`);
  }

}
