import D from "better-sqlite3";
const d = new D(process.argv[2]);
d.exec(`insert into "user"(id,name,email,updatedAt) values('s','n','s@example.test','2026-01-01T00:00:00.000+00:00')`);
