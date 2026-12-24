import Database from "better-sqlite3";
const db = new Database(process.argv[2]);
console.log(JSON.stringify(db.prepare(process.argv[3]).all()));
