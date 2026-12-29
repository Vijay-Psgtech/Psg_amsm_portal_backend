export function formatPodMentees(mentees) {
  if (!Array.isArray(mentees)) return '';
  return mentees
    .filter((mentee) => mentee && typeof mentee === 'object')
    .map((mentee) => [mentee.name, mentee.department, mentee.year].filter(Boolean).join(', '))
    .filter(Boolean)
    .join('\n');
}
