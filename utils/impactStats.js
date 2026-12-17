export function formatImpactStats(approvedMentors, menteesOrAggregate = 0, aggregateArg) {
  const aggregate = aggregateArg
    || (
      menteesOrAggregate
      && typeof menteesOrAggregate === 'object'
      && ('participants' in menteesOrAggregate || 'heldSessions' in menteesOrAggregate)
        ? menteesOrAggregate
        : {}
    );
  const mentees = typeof menteesOrAggregate === 'number'
    ? menteesOrAggregate
    : aggregate.participants?.[0]?.students || 0;
  const participants = aggregate.participants?.[0] || {};
  const sessions = aggregate.heldSessions?.[0] || {};
  const attendanceRecords = sessions.attendanceRecords || 0;

  return {
    mentors: approvedMentors,
    students: mentees || 0,
    pods: participants.pods || 0,
    sessions: sessions.sessions || 0,
    attendance: attendanceRecords
      ? Math.round((sessions.attended / attendanceRecords) * 100)
      : 0,
  };
}
