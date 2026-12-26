import type { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { ServerOptions } from 'socket.io';

/** Socket.IO under another path. The gateway decorator cannot read the config. */
export class LiveAdapter extends IoAdapter {
  private readonly path: string;
  constructor(app: INestApplication, path: string) {
    super(app);
    this.path = path;
  }

  override createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, {
      ...options,
      path: this.path,
    } as ServerOptions);
  }
}
