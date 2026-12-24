import { copyFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
export function fresh(name: string) {
  const f = `${import.meta.dirname}/data/${name}.db`;
  for (const s of ["", "-wal", "-shm"]) rmSync(f + s, { force: true });
  copyFileSync(`${import.meta.dirname}/base.db`, f);
  return f;
}
/** read from a separate process: only committed rows are visible */
export const rows = (f: string, q: string): any[] => JSON.parse(execFileSync("sqlite3", ["-json", f, q], { maxBuffer: 1 << 26 }).toString() || "[]");
export const short = (e: any) => `${e?.code ?? e?.statusCode ?? e?.name}: ${String(e?.message).replace(/\s+/g, " ").slice(-110)}`;
export function watchdog(pending: () => unknown) {
  return setTimeout(() => { console.log("HANG after 60 s", JSON.stringify(pending())); process.exit(2); }, 60_000);
}
