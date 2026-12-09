import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../../users/role';
import { AuthUser } from '../auth-user';
import { RolesGuard } from './roles.guard';

function contextFor(user: AuthUser | undefined, type = 'http'): ExecutionContext {
  return {
    getType: () => type,
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);

  afterEach(() => jest.restoreAllMocks());

  function requireRoles(roles: Role[] | undefined) {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(roles);
  }

  it('allows when the endpoint requires no role', () => {
    requireRoles(undefined);

    expect(guard.canActivate(contextFor({ id: 'u', role: Role.STAFF }))).toBe(true);
  });

  it('allows when the user role is among the required ones', () => {
    requireRoles([Role.ADMIN, Role.SUPERVISOR]);

    expect(guard.canActivate(contextFor({ id: 'u', role: Role.SUPERVISOR }))).toBe(true);
  });

  it('responds 403 when the role is not enough', () => {
    requireRoles([Role.ADMIN]);

    expect(() => guard.canActivate(contextFor({ id: 'u', role: Role.STAFF }))).toThrow(
      ForbiddenException,
    );
  });

  it('does not apply to WebSocket events: the socket authenticates in its own middleware', () => {
    requireRoles([Role.ADMIN]);

    expect(guard.canActivate(contextFor(undefined, 'ws'))).toBe(true);
  });

  it('responds 403 if it arrives without a user by mistake: never open by default', () => {
    requireRoles([Role.ADMIN]);

    expect(() => guard.canActivate(contextFor(undefined))).toThrow(ForbiddenException);
  });
});
