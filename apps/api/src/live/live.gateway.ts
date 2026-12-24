import type { IncomingMessage } from 'node:http';
import { Inject, Logger } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayInit,
} from '@nestjs/websockets';
import { socketEventCatalog, type SocketEventCatalog } from '@repo/schemas';
import type { Server, Socket } from 'socket.io';
import { AUTH, type Auth } from '../auth/auth.ts';
import { toHeaders } from '../auth/headers.ts';

/** The Nest injection token of the web app's origin. */
export const WEB_URL = Symbol('WEB_URL');

type Handshake = Pick<Socket, 'handshake'>;

/**
 * Sends Socket.IO events to the open pages of one user. Server to browser only.
 * ponytail: reaches the sockets of this process only. ADR-0010 says what to add for two.
 */
// No long polling: one request is one connection, so a second api process needs no sticky sessions.
@WebSocketGateway({
  transports: ['websocket'],
  serveClient: false,
  // A refused client that stays is cut after this time.
  connectTimeout: 10_000,
})
export class LiveGateway implements OnGatewayInit<Server> {
  @WebSocketServer()
  private readonly server!: Server;
  private readonly logger = new Logger('Live');
  private readonly auth: Auth;
  private readonly webUrl: string;
  constructor(@Inject(AUTH) auth: Auth, @Inject(WEB_URL) webUrl: string) {
    this.auth = auth;
    this.webUrl = webUrl;
  }

  // Nest guards do not run on a connection, so the check is a Socket.IO middleware.
  afterInit(server: Server) {
    // CORS does not cover WebSocket, and the browser sends the cookie from any same-site page.
    server.engine.use(
      (
        request: IncomingMessage,
        _response: unknown,
        next: (error?: Error) => void,
      ) =>
        next(
          request.headers.origin === this.webUrl
            ? undefined
            : new Error('origin'),
        ),
    );
    server.use((socket, next) => {
      this.userId(socket).then(
        (userId) => {
          if (!userId) return next(new Error('unauthorized'));
          socket.data = { userId };
          next();
        },
        (error: Error) => {
          this.logger.error(error.message);
          // A refusal would be final. The client tries again after a lost connection.
          socket.conn.close();
        },
      );
    });
    server.on('connection', (socket) => {
      void socket.join(`user:${(socket.data as { userId: string }).userId}`);
    });
  }

  /**
   * Call after the commit. Never throws: a lost event must not fail a change that is saved.
   * `catalog` is replaced only in tests.
   */
  async send(
    userId: string,
    event: string,
    data: object,
    catalog: SocketEventCatalog = socketEventCatalog,
  ) {
    try {
      const def = catalog[event];
      if (!def) throw new Error(`not a socket event: ${event}`);
      const payload = def.data.parse(data);
      const sockets = await this.server.in(`user:${userId}`).fetchSockets();
      for (const socket of sockets)
        // A socket outlives a sign-out in another tab, a revoked session and an expired one.
        if ((await this.userId(socket)) === userId) socket.emit(event, payload);
        else socket.disconnect(true);
    } catch (error) {
      this.logger.error(`${event}: ${(error as Error).message}`);
    }
  }

  private async userId({ handshake }: Handshake) {
    const session = await this.auth.api.getSession({
      headers: toHeaders(handshake.headers),
      // A renewed cookie could not reach the browser from here.
      query: { disableRefresh: true, disableCookieCache: true },
    });
    return session?.user.id;
  }
}
