import type {
  ClientToServerEvents,
  JoinResult,
  MessageView,
  ServerToClientEvents,
} from '@hospital-chat/shared';
import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { Namespace, Socket } from 'socket.io';
import { AuthSession, SessionService } from '../auth/session.service';
import { MessagesService } from './messages.service';

interface SocketData {
  session: AuthSession;
  expiryTimer: NodeJS.Timeout;
}

type ChatSocket = Socket<ClientToServerEvents, ServerToClientEvents, never, SocketData>;
type ChatNamespace = Namespace<ClientToServerEvents, ServerToClientEvents, never, SocketData>;

const room = (departmentId: string) => `department:${departmentId}`;

/**
 * Chat push channel. It only notifies: messages are written over HTTP, so
 * there is a single write path with validation and clear error codes. If an
 * event is lost, the HTTP read is the source of truth.
 */
@WebSocketGateway({ namespace: '/chat' })
export class ChatGateway implements OnGatewayInit, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  private readonly server: ChatNamespace;

  constructor(
    private readonly sessions: SessionService,
    private readonly messages: MessagesService,
  ) {}

  /**
   * Authentication goes in a Socket.IO middleware, not in handleConnection:
   * the middleware runs before the connection is accepted, so no client event
   * is processed without a session. If it fails, the client gets connect_error.
   */
  afterInit(namespace: ChatNamespace): void {
    namespace.use((socket, next) => {
      const token: unknown = socket.handshake.auth?.token;
      if (typeof token !== 'string') {
        return next(new Error('Missing token'));
      }
      this.sessions.authenticate(token).then(
        (session) => {
          socket.data.session = session;
          // When the token expires the connection is cut: the socket never outlives the session.
          // setTimeout allows at most ~24.8 days; capped in case the TTL is configured very long.
          const msLeft = Math.min(
            Math.max(session.expiresAt.getTime() - Date.now(), 0),
            2 ** 31 - 1,
          );
          socket.data.expiryTimer = setTimeout(
            () => this.reject(socket, 'Session expired'),
            msLeft,
          );
          next();
        },
        () => next(new Error('Invalid session')),
      );
    });
  }

  handleDisconnect(socket: ChatSocket): void {
    clearTimeout(socket.data.expiryTimer);
  }

  @SubscribeMessage('department:join')
  async join(
    @ConnectedSocket() socket: ChatSocket,
    @MessageBody() data: { departmentId?: unknown },
  ): Promise<JoinResult> {
    const { session } = socket.data;
    const departmentId = data?.departmentId;
    if (typeof departmentId !== 'string' || !isUUID(departmentId)) {
      return { ok: false, message: 'Invalid department' };
    }

    // The session is revalidated: a revoked token (logout, deactivated) does not join new rooms.
    if (!(await this.sessions.isStillValid(session.user.id, session.version))) {
      this.reject(socket, 'The session is no longer valid');
      return { ok: false, message: 'The session is no longer valid' };
    }

    try {
      await this.messages.ensureMember(session.user.id, departmentId);
    } catch {
      return { ok: false, message: 'You do not have access to this department' };
    }

    await socket.join(room(departmentId));
    return { ok: true };
  }

  @SubscribeMessage('department:leave')
  async leave(
    @ConnectedSocket() socket: ChatSocket,
    @MessageBody() data: { departmentId?: unknown },
  ): Promise<JoinResult> {
    if (typeof data?.departmentId === 'string') {
      await socket.leave(room(data.departmentId));
    }
    return { ok: true };
  }

  broadcastNewMessage(message: MessageView): void {
    this.server.to(room(message.departmentId)).emit('message:new', message);
  }

  private reject(socket: ChatSocket, reason: string): void {
    this.logger.debug(`Socket ${socket.id} disconnected: ${reason}`);
    socket.emit('session:invalid', reason);
    socket.disconnect(true);
  }
}
