import { openMongo } from "../../p8/dist/mongo.js";
const db = openMongo("mongodb://localhost:56900/p8_try?replicaSet=rs0");
console.log("typeof db.transaction:", typeof db.transaction);
console.log("keys:", Object.keys(db), Object.getOwnPropertyNames(Object.getPrototypeOf(db)));
await db.close();
