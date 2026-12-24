import { Injectable } from '@nestjs/common';

export type JobHandler = (payload: any) => Promise<unknown>;

/** In-process job registry: name -> handler. No Redis. Jobs register themselves in `onModuleInit`. */
@Injectable()
export class JobsService {
  private readonly handlers = new Map<string, JobHandler>();

  register(name: string, handler: JobHandler) {
    this.handlers.set(name, handler);
  }

  async run(name: string, payload: unknown) {
    const handler = this.handlers.get(name);
    if (!handler) throw new Error(`unknown job: ${name}`);
    return handler(payload);
  }

  names() {
    return [...this.handlers.keys()];
  }
}
