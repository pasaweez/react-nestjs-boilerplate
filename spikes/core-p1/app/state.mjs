import D from "better-sqlite3";
const d = new D(process.argv[2]);
const all = (q) => d.prepare(q).all();
console.log(JSON.stringify({ tables: all("select name from sqlite_master where type='table' order by name").map((r) => r.name), triggers: all("select name from sqlite_master where type='trigger'").length, users: all('select count(*) c from "user"')[0].c, outbox: d.prepare("select name from sqlite_master where name='OutboxEvent'").get() ? all("select count(*) c from OutboxEvent")[0].c : null }));
if (process.argv[3] === "insert") { d.exec(`insert into "user"(id,name,email,updatedAt) values('z','n','z@example.test','2026-01-01T00:00:00.000+00:00')`); console.log("after one more user insert, outbox =", all("select count(*) c from OutboxEvent")[0].c); }
