import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthUser, JwtPayload } from './auth-user';
import { UserCredentialsRepository } from './user-credentials.repository';

export interface AuthSession {
  user: AuthUser;
  /** Session version the token was issued with. */
  version: number;
  expiresAt: Date;
}

/**
 * Validates an access token. Used by the HTTP guard and the Socket.IO gateway:
 * a single implementation, so no channel ends up with weaker rules.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly jwt: JwtService,
    private readonly credentials: UserCredentialsRepository,
  ) {}

  async authenticate(token: string): Promise<AuthSession> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const session = await this.credentials.findSessionState(payload.sub);
    if (!session || !session.isActive || session.tokenVersion !== payload.ver) {
      throw new UnauthorizedException('The session is no longer valid');
    }

    return {
      user: { id: session.id, role: session.role },
      version: payload.ver,
      expiresAt: new Date((payload.exp ?? 0) * 1000),
    };
  }

  /** Is an already authenticated session still valid? (logout, deactivation, PIN reset) */
  async isStillValid(userId: string, version: number): Promise<boolean> {
    const session = await this.credentials.findSessionState(userId);
    return !!session && session.isActive && session.tokenVersion === version;
  }
}
