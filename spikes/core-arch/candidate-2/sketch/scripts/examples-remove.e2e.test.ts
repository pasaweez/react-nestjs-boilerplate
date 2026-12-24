/**
 * K7 proof while core has no real example (E1 not built yet). Layer: integration, CI job, ~minutes.
 *
 * Fixture: `scripts/fixtures/probe-example/` (NOT under a folder named `examples`, so it survives removal
 * and is never imported by core). It mirrors repo paths and touches every seam once:
 *   apps/api/src/examples/probe/probe.module.ts           GET /v1/probes (private) + a tick job `probe-tick`
 *   apps/api/src/examples.ts                              manifest listing ProbeModule and probeTick
 *   apps/api/prisma/schema/examples/probe.prisma          model Probe { id, ownerId, @@index([ownerId]) }
 *   packages/schemas/src/examples/events.ts               'probe.pinged' (owner, app)
 *   packages/schemas/src/examples/socket-events.ts        'probe.changed'
 *   packages/schemas/src/examples.ts                      merge line
 *   apps/mcp/src/examples/probe/ping.ts + src/examples.ts tool `probe_ping`
 *   apps/web/src/routes/examples/probe.tsx + src/examples.ts  page /examples/probe + nav link
 *   examples/compose.examples.yaml                        an extra `probe-stub` service
 *
 * Steps (each in a temp copy made from `git ls-files`, so untracked files cannot leak in):
 *   pristine = copy(); withProbe = copy() + overlay(fixture)
 *   in withProbe: pnpm install --offline; generate; spec:generate
 *     assert openapi.json has /v1/probes and webhooks['probe.pinged']; asyncapi has probe.changed
 *     assert `pnpm --filter mcp tools:list` prints whoami and probe_ping
 *   run pnpm examples:remove in withProbe
 *     assert no dir named examples under apps/, packages/, root (K7 scenario 1, first Then)
 *     assert pnpm build, typecheck, lint, test exit 0 (second Then)
 *     assert openapi.json has no /v1/probes and no probe.pinged; tools:list prints exactly whoami (K7 scenario 3)
 *     assert tree(withProbe) == tree(pristine) after removing the examples folders of pristine and applying
 *       BLANK to its examples.ts files, ignoring prisma/migrations, generated/, node_modules
 *   run pnpm examples:remove again: exit 0, no diff (idempotent)
 * Compose part of K7 scenario 1 runs in the K6 e2e job on the removed copy.
 * When E1 lands, the same test runs on the real examples with the fixture step skipped.
 */
import { describe, it } from 'vitest';

describe('examples:remove', () => {
  it.todo('removes a probe example that touches every seam and leaves the pristine core');
  it.todo('is idempotent');
});
