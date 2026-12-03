<<<<<<< HEAD
export const USER_ROLES = Object.freeze({
  MENTOR: 'mentor',
  MENTEE: 'mentee',
  COORDINATOR: 'coordinator',
  PRINCIPAL: 'principal',
});

export const LEGACY_ROLE_ALIASES = Object.freeze({ student: USER_ROLES.MENTEE });
export const STORED_USER_ROLES = Object.freeze([
  ...Object.values(USER_ROLES),
  ...Object.keys(LEGACY_ROLE_ALIASES),
]);

export const canonicalRole = (role) =>
  Object.hasOwn(LEGACY_ROLE_ALIASES, role) ? LEGACY_ROLE_ALIASES[role] : role;
export const isUserRole = (role) => Object.values(USER_ROLES).includes(canonicalRole(role));
=======
export const canonicalRole = (role) => role === 'student' ? 'mentee' : role;
>>>>>>> origin/main
