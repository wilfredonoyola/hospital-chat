import type { UserProfile } from '@hospital-chat/shared';
import { User } from './user.entity';

/**
 * What the API returns is the packages/shared contract: if this file stops
 * meeting it, the API does not compile. The entity is never returned, so a
 * new field (a hash, internal data) is not exposed by accident.
 */
export type UserResponse = UserProfile;

export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    fullName: user.fullName,
    role: user.role,
    staffCode: user.staffCode,
    email: user.email,
    isActive: user.isActive,
    departments: (user.departments ?? [])
      .map(({ id, name }) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en')),
  };
}
