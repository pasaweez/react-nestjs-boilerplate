import type { Candidate } from "./shared/domain.js";

const DEEPKIT_PATH: string = "../../deepkit/dist/deepkit/src/index.js"; // built separately (TS 6 + Deepkit type compiler), see ../deepkit
export const NAMES = ["kysely", "drizzle", "mikroorm", "typeorm", "prisma"] as const;
export async function loadCandidate(name: string): Promise<Candidate> {
  switch (name) {
    case "kysely": return (await import("./kysely/index.js")).kysely;
    case "drizzle": return (await import("./drizzle/index.js")).drizzle;
    case "mikroorm": return (await import("./mikroorm/index.js")).mikroorm;
    case "typeorm": return (await import("./typeorm/index.js")).typeorm;
    case "prisma": return (await import("./prisma/index.js")).prisma;
    case "prisma6sqlite": return (await import("./prisma/index6sqlite.js")).prisma6sqlite;
    case "deepkit": return (await import(DEEPKIT_PATH)).deepkit;
    default: throw new Error(`unknown candidate ${name}`);
  }
}
