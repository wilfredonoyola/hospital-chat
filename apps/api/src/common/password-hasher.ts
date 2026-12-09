import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';

export abstract class PasswordHasher {
  abstract hash(plain: string): Promise<string>;
  abstract verify(hash: string, plain: string): Promise<boolean>;
  /**
   * Verifies against a hash that never matches. Used when the user does not
   * exist, so the response takes as long as with a real user and timing does
   * not reveal which codes exist (docs/threats.md, A2).
   */
  abstract verifyDummy(plain: string): Promise<false>;
}

/**
 * argon2id with the minimum parameters recommended by OWASP (19 MiB, 2
 * iterations). The library defaults use 64 MiB per hash: ten concurrent
 * logins would be 640 MiB of RAM on a small instance.
 */
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19 * 1024,
  timeCost: 2,
  parallelism: 1,
} as const;

export class Argon2PasswordHasher extends PasswordHasher {
  private dummyHash?: Promise<string>;

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, ARGON2_OPTIONS);
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain);
    } catch {
      return false;
    }
  }

  async verifyDummy(plain: string): Promise<false> {
    this.dummyHash ??= this.hash(randomBytes(32).toString('hex'));
    await this.verify(await this.dummyHash, plain);
    return false;
  }
}
