import type { AttachmentType } from '@repo/schemas';

export interface NewAttachment {
  /** Also the name of the file. */
  id: string;
  taskId: string;
  ownerId: string;
  name: string;
  type: AttachmentType;
  size: number;
}

export interface AttachmentRow extends NewAttachment {
  createdAt: Date;
}

/** Scoped to one owner. */
export interface AttachmentsRepository {
  /** Oldest first. The limit for each user bounds the list. */
  list(ownerId: string, taskId: string): Promise<AttachmentRow[]>;
  find(ownerId: string, id: string): Promise<AttachmentRow | null>;
  /** The deleted row, or null when the owner has no such attachment. */
  delete(ownerId: string, id: string): Promise<AttachmentRow | null>;
  /**
   * Checks the task and inserts in one transaction: the task can go away while its file uploads.
   */
  create(data: NewAttachment): Promise<AttachmentRow | 'no-task'>;
}

export const ATTACHMENTS_REPOSITORY = Symbol('ATTACHMENTS_REPOSITORY');
