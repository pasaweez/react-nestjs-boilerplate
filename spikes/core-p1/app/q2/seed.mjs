import Database from "better-sqlite3";
const d = new Database(process.argv[2]);
d.exec(`insert into user values('u','a@b'); insert into Task values('t','x','u'); insert into OutboxEvent values('o','k')`);
