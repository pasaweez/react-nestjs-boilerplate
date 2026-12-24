// Test data: an app event type that only tests register. The core catalog has none.
import { z } from 'zod';
import { eventCatalog } from '../../../packages/schemas/src/events/catalog.ts';
import { defineEvent } from '../../../packages/schemas/src/events/define.ts';

export const probeCatalog = {
  ...eventCatalog,
  'probe.created': defineEvent({
    raisedBy: 'app',
    summary: 'Test only.',
    data: z.object({ probeId: z.string(), ownerId: z.string() }),
    key: (d) => d.probeId,
    subject: (d) => d.ownerId,
  }),
};
