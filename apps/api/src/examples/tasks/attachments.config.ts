import { resolve } from 'node:path';
import { z } from 'zod';

const schema = z.object({
  /** Folder of the attachment files. A relative path starts at apps/api. */
  ATTACHMENTS_DIR: z.string().min(1).default('./attachments'),
});

/** Its own file, so that it goes away with the example. */
export const attachmentsDir = () =>
  resolve(schema.parse(process.env).ATTACHMENTS_DIR);
