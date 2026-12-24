import { z } from 'zod';
import { defineEvent } from '../events/define.ts';

export const probeSchema = z.object({ id: z.string().min(1) });

export const probeCreated = defineEvent({
  raisedBy: 'app',
  summary: 'Test only.',
  data: probeSchema,
  key: (d) => d.id,
  subject: (d) => d.id,
});
