import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { MAX_ATTACHMENTS_PER_USER, type Attachment } from '@repo/schemas';
import { LiveGateway } from '../../live/live.gateway.ts';
import { AttachmentFiles, type StoredFile } from './attachments.files.ts';
import {
  ATTACHMENTS_REPOSITORY,
  type AttachmentRow,
  type AttachmentsRepository,
} from './attachments.repository.ts';
import { TASKS_REPOSITORY, type TasksRepository } from './tasks.repository.ts';

const view = (row: AttachmentRow): Attachment => ({
  id: row.id,
  taskId: row.taskId,
  name: row.name,
  type: row.type,
  size: row.size,
  createdAt: row.createdAt.toISOString(),
});

const full = () =>
  new ConflictException(`At most ${MAX_ATTACHMENTS_PER_USER} files`);

/** For display: no control characters, at most 255 characters, never empty. */
export const displayName = (name: string) =>
  name
    .replace(/\p{Cc}/gu, '')
    .slice(0, 255)
    // The cut can split a character in two: drop the first half.
    .replace(/[\uD800-\uDBFF]$/, '') || 'file';

@Injectable()
export class AttachmentsService implements OnModuleInit {
  private readonly attachments: AttachmentsRepository;
  private readonly tasks: TasksRepository;
  private readonly files: AttachmentFiles;
  private readonly live: LiveGateway;
  constructor(
    @Inject(ATTACHMENTS_REPOSITORY) attachments: AttachmentsRepository,
    @Inject(TASKS_REPOSITORY) tasks: TasksRepository,
    @Inject(AttachmentFiles) files: AttachmentFiles,
    @Inject(LiveGateway) live: LiveGateway,
  ) {
    this.attachments = attachments;
    this.tasks = tasks;
    this.files = files;
    this.live = live;
  }

  /** Before api listens: the folder must be there for the first upload. */
  async onModuleInit() {
    await this.files.prepare();
  }

  private changed(ownerId: string, taskId: string) {
    void this.live.send(ownerId, 'task.changed', { taskId });
  }

  /** Before the body is read. `create` checks both again. */
  async assertCanAdd(ownerId: string, taskId: string) {
    if (!(await this.tasks.find(ownerId, taskId)))
      throw new NotFoundException();
    if ((await this.attachments.count(ownerId)) >= MAX_ATTACHMENTS_PER_USER)
      throw full();
  }

  async list(ownerId: string, taskId: string) {
    if (!(await this.tasks.find(ownerId, taskId)))
      throw new NotFoundException();
    return (await this.attachments.list(ownerId, taskId)).map(view);
  }

  /** The file is complete on disk. Without a row it must go away again. */
  async create(
    ownerId: string,
    taskId: string,
    { id, type, size, originalname }: StoredFile & { originalname: string },
  ) {
    try {
      const name = displayName(originalname);
      const row = await this.attachments.create(
        { id, taskId, ownerId, name, type, size },
        MAX_ATTACHMENTS_PER_USER,
      );
      if (row === 'no-task') throw new NotFoundException();
      if (row === 'full') throw full();
      this.changed(ownerId, taskId);
      return view(row);
    } catch (error) {
      await this.files.discard(id);
      throw error;
    }
  }

  async open(ownerId: string, id: string) {
    const attachment = await this.attachments.find(ownerId, id);
    if (!attachment) throw new NotFoundException();
    try {
      return { attachment, file: await this.files.read(id) };
    } catch (error) {
      // The row came back from a backup, the file did not.
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        throw new NotFoundException();
      throw error;
    }
  }

  async delete(ownerId: string, id: string) {
    const attachment = await this.attachments.delete(ownerId, id);
    if (!attachment) throw new NotFoundException();
    await this.files.discard(id);
    this.changed(ownerId, attachment.taskId);
  }
}
