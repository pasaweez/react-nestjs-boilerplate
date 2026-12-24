import type { Candidate } from "./shared/domain.js";

const P8_PATH: string = "../../p8/dist/index.js"; // built separately in ../p8 (Prisma 8 rc), see README
export const NAMES = ["mikroorm", "prisma", "prisma8"] as const;
export async function loadCandidate(name: string): Promise<Candidate> {
  switch (name) {
    case "mikroorm": return (await import("./mikroorm/index.js")).mikroorm;
    case "prisma": return (await import("./prisma/index.js")).prisma;
    case "prisma8": return (await import(P8_PATH)).prisma8;
    default: throw new Error(`unknown candidate ${name}`);
  }
}
