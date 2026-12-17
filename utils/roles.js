const COORDINATOR_ROLES = new Set(['coordinator', 'hod', 'tutor', 'faculty_coordinator', 'program_coordinator']);

export const canonicalRole = (role) => {
  if (role === 'student') return 'mentee';
  return COORDINATOR_ROLES.has(role) ? 'coordinator' : role;
};