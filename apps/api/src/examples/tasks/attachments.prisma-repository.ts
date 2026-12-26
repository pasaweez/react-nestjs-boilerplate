import type { AttachmentType } from '@repo/schemas';
import type { Db } from '../../db/db.ts';
import type { Attachment } from '../../generated/client.ts';
import type {
  AttachmentRow,
  AttachmentsRepository,
  NewAttachment,
} from './attachments.repository.ts';

// SQLite stores the type as text. Only `AttachmentFiles` sets it.
const row = (attachment: Attachment): AttachmentRow => ({
  ...attachment,
  type: attachment.type as AttachmentType,
});

export class AttachmentsPrismaRepository implements AttachmentsRepository {
  private readonly db: Db;
  constructor(db: Db) {
    this.db = db;
  }

  async list(ownerId: string, taskId: string) {
    const attachments = await this.db.client.attachment.findMany({
      where: { ownerId, taskId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return attachments.map(row);
  }

  count(ownerId: string) {
    return this.db.client.attachment.count({ where: { ownerId } });
  }

  async find(ownerId: string, id: string) {
    const attachment = await this.db.client.attachment.findFirst({
      where: { id, ownerId },
    });
    return attachment && row(attachment);
  }

  create(data: NewAttachment, max: number) {
    const { ownerId, taskId } = data;
    // The transaction holds the write lock, as in TasksPrismaRepository.create.
    return this.db.transaction(async (tx) => {
      if (!(await tx.task.count({ where: { id: taskId, ownerId } })))
        return 'no-task';
      if ((await tx.attachment.count({ where: { ownerId } })) >= max)
        return 'full';
      return row(await tx.attachment.create({ data }));
    });
  }

  delete(ownerId: string, id: string) {
    return this.db.transaction(async (tx) => {
      const attachment = await tx.attachment.findFirst({
        where: { id, ownerId },
      });
      if (!attachment) return null;
      await tx.attachment.delete({ where: { id } });
      return row(attachment);
    });
  }
}
