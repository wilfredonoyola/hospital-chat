import type * as Contract from '@hospital-chat/shared';
import { MESSAGE_PRIORITIES, MessagePriority } from './messages/message.entity';
import { Role } from './users/role';

/**
 * Contract test between the API and its clients. Most of it is checked at
 * compile time: controllers return the packages/shared types, so an
 * incompatible change breaks the API or web build.
 *
 * This covers what the compiler cannot see on its own: that the values the
 * API uses at runtime (roles, priorities) are exactly the contract's, in both
 * directions. If the API adds a role the clients do not know, typecheck fails.
 */
type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

const roleMatches: Equals<Role, Contract.Role> = true;
const priorityMatches: Equals<MessagePriority, Contract.MessagePriority> = true;

describe('API ↔ clients contract (packages/shared)', () => {
  it('API roles and priorities are exactly the contract ones', () => {
    expect(roleMatches && priorityMatches).toBe(true);
    expect([...Object.values(Role)].sort()).toEqual(['ADMIN', 'STAFF', 'SUPERVISOR']);
    expect([...MESSAGE_PRIORITIES].sort()).toEqual(['NORMAL', 'URGENT']);
  });
});
