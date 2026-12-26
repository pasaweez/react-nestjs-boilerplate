import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
  StandardSchemaValidationPipe,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  MAX_TASKS_PER_USER,
  completeTaskSchema,
  createTaskSchema,
  listTasksSchema,
} from '@repo/schemas';
import { z } from 'zod';
import { Public } from '../../auth/public.ts';
import { ApiInternalTokenGuard } from '../../internal/internal-token.guard.ts';
import { TasksService } from './tasks.service.ts';

const userId = z.string().min(1);
const listSchema = z.strictObject({ userId, input: listTasksSchema });
const createSchema = z.strictObject({ userId, input: createTaskSchema });
const completeSchema = z.strictObject({ userId, input: completeTaskSchema });

/** Example E7, for mcp only. mcp checked the credential and sends the user it belongs to. */
@Public()
@ApiExcludeController()
@UseGuards(ApiInternalTokenGuard)
@Controller('internal/tasks')
@UsePipes(new StandardSchemaValidationPipe())
export class TasksInternalController {
  private readonly tasks: TasksService;
  constructor(@Inject(TasksService) tasks: TasksService) {
    this.tasks = tasks;
  }

  @Post('list')
  @HttpCode(200)
  async list(
    @Body({ schema: listSchema }) { userId, input }: z.infer<typeof listSchema>,
  ) {
    const { status, dueBefore } = input;
    // Filtered here: the task limit bounds the list.
    return (
      await this.tasks.list(userId, {}, { limit: MAX_TASKS_PER_USER })
    ).items.filter(
      (task) =>
        (!status || task.status === status) &&
        (!dueBefore ||
          (task.dueAt !== null && new Date(task.dueAt) < new Date(dueBefore))),
    );
  }

  @Post('create')
  create(
    @Body({ schema: createSchema })
    { userId, input }: z.infer<typeof createSchema>,
  ) {
    return this.tasks.create(userId, input);
  }

  @Post('complete')
  @HttpCode(200)
  complete(
    @Body({ schema: completeSchema })
    { userId, input }: z.infer<typeof completeSchema>,
  ) {
    return this.tasks.update(userId, input.taskId, { status: 'done' });
  }
}
