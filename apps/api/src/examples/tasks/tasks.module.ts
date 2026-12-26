import { Module } from '@nestjs/common';
import { MultipartModule } from '@nestjs/platform-fastify/multipart';
import { MAX_ATTACHMENT_BYTES } from '@repo/schemas';
import { DB, type Db } from '../../db/db.ts';
import { attachmentsDir } from './attachments.config.ts';
import {
  AttachmentsController,
  CanAddAttachmentGuard,
} from './attachments.controller.ts';
import { AttachmentFiles } from './attachments.files.ts';
import { AttachmentsPrismaRepository } from './attachments.prisma-repository.ts';
import { ATTACHMENTS_REPOSITORY } from './attachments.repository.ts';
import { AttachmentsService } from './attachments.service.ts';
import { TasksInternalController } from './tasks-internal.controller.ts';
import { TasksController } from './tasks.controller.ts';
import { TasksPrismaRepository } from './tasks.prisma-repository.ts';
import { TASKS_REPOSITORY } from './tasks.repository.ts';
import { TasksService } from './tasks.service.ts';

@Module({
  imports: [
    // The options of `FileInterceptor`. Nest adds @fastify/multipart to the server by itself.
    MultipartModule.registerAsync({
      useFactory: () => ({
        storage: new AttachmentFiles(attachmentsDir()),
        limits: { fileSize: MAX_ATTACHMENT_BYTES, fields: 0 },
      }),
    }),
  ],
  controllers: [
    TasksController,
    TasksInternalController,
    AttachmentsController,
  ],
  providers: [
    TasksService,
    AttachmentsService,
    CanAddAttachmentGuard,
    {
      provide: AttachmentFiles,
      useFactory: () => new AttachmentFiles(attachmentsDir()),
    },
    {
      provide: TASKS_REPOSITORY,
      inject: [DB],
      useFactory: (db: Db) => new TasksPrismaRepository(db),
    },
    {
      provide: ATTACHMENTS_REPOSITORY,
      inject: [DB],
      useFactory: (db: Db) => new AttachmentsPrismaRepository(db),
    },
  ],
})
export class TasksModule {}
