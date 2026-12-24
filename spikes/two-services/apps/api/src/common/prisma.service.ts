import { Injectable } from "@nestjs/common";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client.js";
import { config } from "../config.js";
@Injectable()
export class PrismaService extends PrismaClient {
  constructor() { super({ adapter: new PrismaBetterSqlite3({ url: config.databaseUrl }) }); }
}
