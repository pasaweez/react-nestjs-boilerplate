import { MikroORM } from "@mikro-orm/sqlite";
import { sqlEntities } from "./entities.mjs";
const orm = await MikroORM.init({ dbName: ":memory:", entities: sqlEntities, discovery: { warnWhenNoEntities: false } });
console.log(await orm.schema.getCreateSchemaSQL());
await orm.close();
