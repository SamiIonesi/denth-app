import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { SkipThrottle } from '@nestjs/throttler';
import { Server, Socket } from 'socket.io';

/**
 * Socket.IO entry point. A client connects with its access token:
 *   io(url, { auth: { token: accessToken } })
 * and is placed in a private room `user:<id>`. Server-side services push
 * events (notifications, chat messages, slot changes) through the
 * emit* methods below.
 *
 * Events sent to clients:
 *   notification:new   a new in-app notification
 *   chat:message       a new chat message
 *   slots:changed      {doctorId, date} free slots changed for a doctor
 * Events accepted from clients:
 *   slots:subscribe / slots:unsubscribe  {doctorId}
 */
@SkipThrottle()
@WebSocketGateway({
  cors: {
    origin: (process.env.FRONTEND_URL ?? 'http://localhost:5173').split(','),
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(private readonly jwtService: JwtService) {}

  async handleConnection(client: Socket) {
    try {
      const authToken = client.handshake.auth?.token as string | undefined;
      const header = client.handshake.headers.authorization;
      const token = authToken ?? header?.replace(/^Bearer\s+/i, '');
      if (!token) throw new Error('missing token');

      const payload = await this.jwtService.verifyAsync<{ sub: number }>(
        token,
        { secret: process.env.JWT_ACCESS_SECRET },
      );
      Object.assign(client.data as object, { userId: payload.sub });
      await client.join(`user:${payload.sub}`);
    } catch {
      this.logger.debug('Socket rejected: invalid or missing token.');
      client.disconnect(true);
    }
  }

  @SubscribeMessage('slots:subscribe')
  async subscribeSlots(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { doctorId?: number },
  ) {
    if (typeof body?.doctorId === 'number') {
      await client.join(`slots:${body.doctorId}`);
    }
  }

  @SubscribeMessage('slots:unsubscribe')
  async unsubscribeSlots(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { doctorId?: number },
  ) {
    if (typeof body?.doctorId === 'number') {
      await client.leave(`slots:${body.doctorId}`);
    }
  }

  emitToUser(userId: number, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  emitSlotsChanged(doctorId: number, date: string) {
    this.server?.to(`slots:${doctorId}`).emit('slots:changed', {
      doctorId,
      date,
    });
  }
}
