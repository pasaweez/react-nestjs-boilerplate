# Rebuilding the spikes

On 2026-12-21, `node_modules`, `dist`, `.turbo`, and JS `build` folders were deleted from every spike to free 11.5 GB. Source, `package.json`, lockfiles, Go binaries, and results were kept.

To run a spike again, install from its lockfile so the versions match the measured results:

- Folder with `pnpm-lock.yaml`: `pnpm install --frozen-lockfile`
- Folder with `package-lock.json`: `npm ci`
- Then run the spike's own build step from its `package.json` or README.

Some spikes linked `node_modules` to a shared folder (for example `queue-scheduler/bench`). Install in the folder the link pointed to first.

