import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  StandardSchemaValidationPipe,
  UsePipes,
} from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  createTaskSchema,
  taskPageSchema,
  taskQuerySchema,
  taskSchema,
  updateTaskSchema,
  type CreateTask,
  type TaskQuery,
  type TaskStatus,
  type UpdateTask,
} from '@repo/schemas';
import type { SessionRequest } from '../../auth/session.guard.ts';
import { ApiDoc, openApiSchema } from '../../docs/api-doc.ts';
import { TasksService } from './tasks.service.ts';

const STATUSES: Record<NonNullable<TaskQuery['state']>, TaskStatus[]> = {
  open: ['todo', 'doing'],
  done: ['done'],
};

@ApiTags('private')
@ApiCookieAuth()
@Controller('v1/tasks')
@UsePipes(new StandardSchemaValidationPipe())
export class TasksController {
  private readonly tasks: TasksService;
  constructor(@Inject(TasksService) tasks: TasksService) {
    this.tasks = tasks;
  }

  @Get()
  @ApiDoc({
    id: 'listTasks',
    summary: 'List your tasks',
    description:
      'Newest first, in pages. Send `nextCursor` as `cursor` to get the next page. It is null on the last page.',
    response: taskPageSchema,
    errors: [400, 401],
  })
  @ApiQuery({
    name: 'state',
    required: false,
    schema: openApiSchema(taskQuerySchema.shape.state, 'input'),
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: openApiSchema(taskQuerySchema.shape.limit, 'input'),
  })
  @ApiQuery({
    name: 'cursor',
    required: false,
    schema: openApiSchema(taskQuerySchema.shape.cursor, 'input'),
  })
  list(
    @Req() { user }: SessionRequest,
    @Query({ schema: taskQuerySchema }) { state, ...page }: TaskQuery,
  ) {
    return this.tasks.list(
      user.id,
      { statuses: state && STATUSES[state] },
      page,
    );
  }

  @Post()
  @ApiDoc({
    id: 'createTask',
    summary: 'Add a task',
    description: 'Refused with 409 when you are at the task limit.',
    status: 201,
    response: taskSchema,
    errors: [400, 401, 409],
  })
  @ApiBody({ schema: openApiSchema(createTaskSchema, 'input') })
  create(
    @Req() { user }: SessionRequest,
    @Body({ schema: createTaskSchema }) body: CreateTask,
  ) {
    return this.tasks.create(user.id, body);
  }

  @Get(':id')
  @ApiDoc({
    id: 'getTask',
    summary: 'One task',
    description: 'Only your own.',
    response: taskSchema,
    errors: [401, 404],
  })
  get(@Req() { user }: SessionRequest, @Param('id') id: string) {
    return this.tasks.get(user.id, id);
  }

  @Patch(':id')
  @ApiDoc({
    id: 'updateTask',
    summary: 'Change a task',
    description:
      'Absent fields keep their value. The server sets `completedAt` from `status`.',
    response: taskSchema,
    errors: [400, 401, 404],
  })
  @ApiBody({ schema: openApiSchema(updateTaskSchema, 'input') })
  update(
    @Req() { user }: SessionRequest,
    @Param('id') id: string,
    @Body({ schema: updateTaskSchema }) body: UpdateTask,
  ) {
    return this.tasks.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiDoc({
    id: 'deleteTask',
    summary: 'Delete a task',
    description: 'Only your own.',
    status: 204,
    errors: [401, 404],
  })
  delete(@Req() { user }: SessionRequest, @Param('id') id: string) {
    return this.tasks.delete(user.id, id);
  }
}
