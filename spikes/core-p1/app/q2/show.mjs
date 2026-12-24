import Database from "better-sqlite3";
const d = new Database(process.argv[2]);
const tables = d.prepare("select name from sqlite_master where type='table' and name not like '\\_%' escape '\\'").all().map((r) => r.name);
console.log(Object.fromEntries(tables.map((t) => [t, d.prepare(`select count(*) c from "${t}"`).get().c])));
