import { writeFileSync } from 'node:fs';

/** Writes `file` while `healthy()` is true, so its age tells a health check how the worker is. */
export function startHeartbeat(
  file: string,
  healthy: () => boolean,
  everyMs = 5_000,
) {
  const beat = () => {
    if (!healthy()) return;
    // A failed write must not stop the worker; the stale file fails the check.
    try {
      writeFileSync(file, '');
    } catch (error) {
      console.error(`heartbeat: ${(error as Error).message}`);
    }
  };
  beat();
  const timer = setInterval(beat, everyMs);
  return () => clearInterval(timer);
}
