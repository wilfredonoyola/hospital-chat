import { Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Clock } from '../common/clock';
import { PasswordHasher } from '../common/password-hasher';
import { Env } from '../config/env';
import { Role } from '../users/role';
import { AuthService, INVALID_CREDENTIALS } from './auth.service';
import { LoginCandidate, UserCredentialsRepository } from './user-credentials.repository';

class FakeClock extends Clock {
  constructor(private current: Date) {
    super();
  }
  now() {
    return this.current;
  }
  advanceMinutes(minutes: number) {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}

/** Fake hasher: the "hash" is the text with a prefix. Fast and deterministic. */
class FakeHasher extends PasswordHasher {
  verifyDummy = jest.fn(() => Promise.resolve(false as const));
  hash = (plain: string) => Promise.resolve(`hashed:${plain}`);
  verify = jest.fn((hash: string, plain: string) => Promise.resolve(hash === `hashed:${plain}`));
}

const NOW = new Date('2026-11-12T08:00:00Z');
const CONFIG = { LOGIN_MAX_ATTEMPTS: 5, LOGIN_LOCK_MINUTES: 15, JWT_TTL_SECONDS: 1800 };

function candidate(overrides: Partial<LoginCandidate> = {}): LoginCandidate {
  return {
    id: 'user-1',
    fullName: 'Ana Martínez',
    role: Role.STAFF,
    isActive: true,
    failedLoginAttempts: 0,
    lockedUntil: null,
    tokenVersion: 3,
    secretHash: 'hashed:2580',
    ...overrides,
  };
}

describe('AuthService', () => {
  let service: AuthService;
  let credentials: jest.Mocked<UserCredentialsRepository>;
  let hasher: FakeHasher;
  let clock: FakeClock;
  let jwt: { signAsync: jest.Mock };

  beforeEach(() => {
    credentials = {
      findStaffByCode: jest.fn(),
      findAdminByEmail: jest.fn(),
      registerFailedLogin: jest.fn().mockResolvedValue(false),
      resetFailedLogins: jest.fn(),
      findSessionState: jest.fn(),
      revokeSessions: jest.fn(),
    } as unknown as jest.Mocked<UserCredentialsRepository>;
    hasher = new FakeHasher();
    clock = new FakeClock(NOW);
    jwt = { signAsync: jest.fn().mockResolvedValue('signed.jwt.token') };
    const config = { get: (key: keyof typeof CONFIG) => CONFIG[key] };

    service = new AuthService(
      credentials,
      hasher,
      jwt as unknown as JwtService,
      clock,
      config as unknown as ConfigService<Env, true>,
    );
  });

  describe('staff login', () => {
    it('issues a token with the id and session version', async () => {
      credentials.findStaffByCode.mockResolvedValue(candidate());

      const result = await service.loginStaff('enf001', '2580');

      expect(credentials.findStaffByCode).toHaveBeenCalledWith('ENF001');
      expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'user-1', ver: 3 }, { expiresIn: 1800 });
      expect(result).toEqual({
        accessToken: 'signed.jwt.token',
        tokenType: 'Bearer',
        expiresIn: 1800,
        user: { id: 'user-1', fullName: 'Ana Martínez', role: Role.STAFF },
      });
    });

    it.each([
      ['the code does not exist', null],
      ['the account is inactive', candidate({ isActive: false })],
      ['the account is locked', candidate({ lockedUntil: new Date(NOW.getTime() + 60_000) })],
    ])(
      'if %s it returns the same error and computes a dummy hash to equalize timing',
      async (_case, found) => {
        credentials.findStaffByCode.mockResolvedValue(found);

        await expect(service.loginStaff('ENF001', '2580')).rejects.toThrow(
          new UnauthorizedException(INVALID_CREDENTIALS),
        );
        expect(hasher.verifyDummy).toHaveBeenCalledWith('2580');
        expect(credentials.registerFailedLogin).not.toHaveBeenCalled();
      },
    );

    it('with a wrong PIN it returns the same error and records the failed attempt', async () => {
      credentials.findStaffByCode.mockResolvedValue(candidate());

      await expect(service.loginStaff('ENF001', '9999')).rejects.toThrow(INVALID_CREDENTIALS);

      const lockUntil = new Date(NOW.getTime() + 15 * 60_000);
      expect(credentials.registerFailedLogin).toHaveBeenCalledWith('user-1', 5, lockUntil);
    });

    it('allows sign-in once the lockout expired and resets the counter', async () => {
      credentials.findStaffByCode.mockResolvedValue(
        candidate({ lockedUntil: new Date(NOW.getTime() + 15 * 60_000) }),
      );
      await expect(service.loginStaff('ENF001', '2580')).rejects.toThrow(INVALID_CREDENTIALS);

      clock.advanceMinutes(16);
      await service.loginStaff('ENF001', '2580');

      expect(credentials.resetFailedLogins).toHaveBeenCalledWith('user-1');
    });

    it('does not write to the database on a successful login without prior attempts', async () => {
      credentials.findStaffByCode.mockResolvedValue(candidate());

      await service.loginStaff('ENF001', '2580');

      expect(credentials.resetFailedLogins).not.toHaveBeenCalled();
    });
  });

  describe('admin login', () => {
    it('normalizes the email to lowercase before searching', async () => {
      credentials.findAdminByEmail.mockResolvedValue(
        candidate({ role: Role.ADMIN, secretHash: 'hashed:a-long-password' }),
      );

      const result = await service.loginAdmin('Admin@Hospital.Local', 'a-long-password');

      expect(credentials.findAdminByEmail).toHaveBeenCalledWith('admin@hospital.local');
      expect(result.user.role).toBe(Role.ADMIN);
    });
  });

  it('logout revokes all of the user sessions', async () => {
    await service.logout('user-1');

    expect(credentials.revokeSessions).toHaveBeenCalledWith('user-1');
  });

  describe('security events (logs)', () => {
    let warn: jest.SpyInstance;
    let info: jest.SpyInstance;

    beforeEach(() => {
      warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      info = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });
    afterEach(() => jest.restoreAllMocks());

    it.each([
      ['unknown_identifier', null],
      ['inactive', candidate({ isActive: false })],
      ['locked', candidate({ lockedUntil: new Date(NOW.getTime() + 60_000) })],
      ['wrong_secret', candidate()],
    ])('logs the internal reason %s without changing the response', async (reason, found) => {
      credentials.findStaffByCode.mockResolvedValue(found);

      await expect(service.loginStaff('enf001', '9999')).rejects.toThrow(INVALID_CREDENTIALS);

      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'auth.login_failed',
          method: 'staff',
          identifier: 'ENF001',
          reason,
        }),
      );
    });

    it('never logs the PIN', async () => {
      credentials.findStaffByCode.mockResolvedValue(candidate());

      await expect(service.loginStaff('ENF001', '9999')).rejects.toThrow();
      await service.loginStaff('ENF001', '2580');

      const logged = JSON.stringify([...warn.mock.calls, ...info.mock.calls]);
      expect(logged).not.toMatch(/9999|2580/);
    });

    it('logs the account lockout so it can alert', async () => {
      credentials.findStaffByCode.mockResolvedValue(candidate());
      credentials.registerFailedLogin.mockResolvedValue(true);

      await expect(service.loginStaff('ENF001', '9999')).rejects.toThrow();

      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({ event: 'auth.account_locked', userId: 'user-1' }),
      );
    });

    it('logs successful login and logout', async () => {
      credentials.findStaffByCode.mockResolvedValue(candidate());

      await service.loginStaff('ENF001', '2580');
      await service.logout('user-1');

      expect(info).toHaveBeenCalledWith(
        expect.objectContaining({ event: 'auth.login_succeeded', userId: 'user-1' }),
      );
      expect(info).toHaveBeenCalledWith({ event: 'auth.logout', userId: 'user-1' });
    });
  });
});
