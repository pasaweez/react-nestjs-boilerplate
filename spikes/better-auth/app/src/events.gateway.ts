// Socket.IO handshake auth with the Better Auth session (cookie or bearer token in auth.token).
import { OnGatewayInit, WebSocketGateway, WebSocketServer, SubscribeMessage } from "@nestjs/websockets";
import { Inject } from "@nestjs/common";
import type { Server } from "socket.io";
import { SPA_ORIGIN } from "./auth.js";

export const AUTH = "BA_AUTH";
@WebSocketGateway({ cors: { origin: SPA_ORIGIN, credentials: true } })
export class EventsGateway implements OnGatewayInit {
  @WebSocketServer() server!: Server;
  constructor(@Inject(AUTH) private auth: any) {}
  afterInit(server: Server) {
    server.use(async (socket, next) => {
      const headers = new Headers();
      const token = socket.handshake.auth?.token as string | undefined;
      if (token) { headers.set("authorization", `Bearer ${token}`); socket.handshake.headers.authorization = `Bearer ${token}`; } // the lib's global AuthGuard re-checks every message from handshake.headers only
      else if (socket.handshake.headers.cookie) headers.set("cookie", socket.handshake.headers.cookie);
      try { const s = await this.auth.api.getSession({ headers }); if (!s) return next(new Error("unauthorized")); socket.data.user = { id: s.user.id }; next(); }
      catch { next(new Error("unauthorized")); }
    });
  }
  @SubscribeMessage("ping") ping() { return { pong: true }; }
}
