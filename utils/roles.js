const COORDINATOR_ROLES = new Set(['coordinator', 'hod', 'tutor', 'program_coordinator', 'faculty_coordinator', 'principal']);

export const canonicalRole = (role) => {
  if (role === 'student') return 'mentee';
  return COORDINATOR_ROLES.has(role) ? 'coordinator' : role;
};