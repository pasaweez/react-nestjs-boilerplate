import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Injectable,
  Param,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import {
  FileInterceptor,
  type UploadedMultipartFile,
} from '@nestjs/platform-fastify/multipart';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { attachmentSchema } from '@repo/schemas';
import { z } from 'zod';
import type { SessionRequest } from '../../auth/session.guard.ts';
import { ApiDoc } from '../../docs/api-doc.ts';
import type { StoredFile } from './attachments.files.ts';
import { AttachmentsService } from './attachments.service.ts';

/** A guard, because it runs before the interceptor that reads the body. */
@Injectable()
export class CanAddAttachmentGuard implements CanActivate {
  private readonly attachments: AttachmentsService;
  constructor(@Inject(AttachmentsService) attachments: AttachmentsService) {
    this.attachments = attachments;
  }

  async canActivate(context: ExecutionContext) {
    const { user, params } = context
      .switchToHttp()
      .getRequest<SessionRequest & { params: { id: string } }>();
    await this.attachments.assertCanAdd(user.id, params.id);
    return true;
  }
}

/** RFC 8187. `encodeURIComponent` leaves four characters that it does not allow. */
const encodeName = (name: string) =>
  encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

@ApiTags('private')
@ApiCookieAuth()
@Controller('v1')
export class AttachmentsController {
  private readonly attachments: AttachmentsService;
  constructor(@Inject(AttachmentsService) attachments: AttachmentsService) {
    this.attachments = attachments;
  }

  @Get('tasks/:id/attachments')
  @ApiDoc({
    id: 'listAttachments',
    summary: 'List the files of a task',
    description: 'Oldest first. All of them: the file limit bounds the list.',
    response: z.array(attachmentSchema),
    errors: [401, 404],
  })
  list(@Req() { user }: SessionRequest, @Param('id') id: string) {
    return this.attachments.list(user.id, id);
  }

  @Post('tasks/:id/attachments')
  @UseGuards(CanAddAttachmentGuard)
  @UseInterceptors(FileInterceptor('file'))
  @ApiDoc({
    id: 'createAttachment',
    summary: 'Add a file to a task',
    description:
      'One PNG, JPEG or PDF file of at most 5 MB. The content decides the type. Refused with 409 when you are at the file limit.',
    status: 201,
    response: attachmentSchema,
    errors: [400, 401, 404, 409, 413, 415],
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  create(
    @Req() { user }: SessionRequest,
    @Param('id') id: string,
    @UploadedFile() file?: UploadedMultipartFile & StoredFile,
  ) {
    if (!file) throw new BadRequestException('Send one file in "file"');
    return this.attachments.create(user.id, id, file);
  }

  @Get('attachments/:id/file')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, no-store')
  @ApiDoc({
    id: 'downloadAttachment',
    summary: 'Download a file',
    description: 'Only your own. Always sent as an attachment.',
    errors: [401, 404],
  })
  async download(@Req() { user }: SessionRequest, @Param('id') id: string) {
    const { attachment, file } = await this.attachments.open(user.id, id);
    return new StreamableFile(file.createReadStream(), {
      type: attachment.type,
      length: attachment.size,
      disposition: `attachment; filename*=UTF-8''${encodeName(attachment.name)}`,
    });
  }

  @Delete('attachments/:id')
  @HttpCode(204)
  @ApiDoc({
    id: 'deleteAttachment',
    summary: 'Delete a file',
    description: 'Only your own.',
    status: 204,
    errors: [401, 404],
  })
  delete(@Req() { user }: SessionRequest, @Param('id') id: string) {
    return this.attachments.delete(user.id, id);
  }
}
