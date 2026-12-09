import { Role } from '../users/role';

/** Authenticated user of the current request. The role is read from the database, not the token. */
export interface AuthUser {
  id: string;
  role: Role;
}

export interface JwtPayload {
  sub: string;
  /** Session version: if it does not match the database, the token is revoked. */
  ver: number;
  /** Expiry in seconds since epoch; added by jsonwebtoken when signing. */
  exp?: number;
}
