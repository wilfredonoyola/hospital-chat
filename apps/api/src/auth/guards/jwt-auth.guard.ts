import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthUser } from '../auth-user';
import { IS_PUBLIC_KEY } from '../decorators';
import { SessionService } from '../session.service';

/**
 * Global authentication guard. No Passport: for a custom JWT it is a few
 * lines and you can see exactly what is validated (see ADR 0003).
 *
 * Validation lives in SessionService (signature, active user and session
 * version) and is the same one used by the chat socket.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // APP_GUARDs also run on WebSocket events. The chat socket authenticates
    // once, in ChatGateway's connection middleware.
    if (context.getType() !== 'http') {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = this.extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedException('Missing access token');
    }

    request.user = (await this.sessions.authenticate(token)).user;
    return true;
  }

  private extractBearerToken(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' && token ? token : undefined;
  }
}
