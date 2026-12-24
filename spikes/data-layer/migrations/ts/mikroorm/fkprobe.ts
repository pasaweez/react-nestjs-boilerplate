import { MikroORM } from "@mikro-orm/sqlite"; import cfg from "./mikro-orm.config.ts";
const orm = await MikroORM.init(cfg); console.log(JSON.stringify(await orm.em.getConnection().execute("pragma foreign_keys"))); await orm.close();
