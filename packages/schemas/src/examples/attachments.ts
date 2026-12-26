import { z } from 'zod';

export const MAX_ATTACHMENTS_PER_USER = 20;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export const attachmentTypeSchema = z.enum([
  'image/png',
  'image/jpeg',
  'application/pdf',
]);
export type AttachmentType = z.infer<typeof attachmentTypeSchema>;

export const attachmentSchema = z.object({
  id: z.string(),
  taskId: z.string(),
  /** From the client, for display only. */
  name: z.string(),
  /** Read from the content by api. */
  type: attachmentTypeSchema,
  /** In bytes. */
  size: z.int(),
  createdAt: z.iso.datetime(),
});
export type Attachment = z.infer<typeof attachmentSchema>;
