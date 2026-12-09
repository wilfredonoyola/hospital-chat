export const Role = {
  ADMIN: 'ADMIN',
  SUPERVISOR: 'SUPERVISOR',
  STAFF: 'STAFF',
} as const;

export type Role = (typeof Role)[keyof typeof Role];

/** Roles that sign in with code + PIN and that an admin can manage via the API. */
export const STAFF_ROLES = [Role.SUPERVISOR, Role.STAFF] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
