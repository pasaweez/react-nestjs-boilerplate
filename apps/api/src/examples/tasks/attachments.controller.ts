import {
  BadRequestException,
  Controller,
  Inject,
  Injectable,
  Param,
  Post,
  Req,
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

@ApiTags('private')
@ApiCookieAuth()
@Controller('v1')
export class AttachmentsController {
  private readonly attachments: AttachmentsService;
  constructor(@Inject(AttachmentsService) attachments: AttachmentsService) {
    this.attachments = attachments;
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
}
