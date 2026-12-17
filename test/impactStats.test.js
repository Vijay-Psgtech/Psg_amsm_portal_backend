import test from 'node:test';
import assert from 'node:assert/strict';
import { formatImpactStats } from '../utils/impactStats.js';

test('formats live counts and calculates attendance from recorded responses', () => {
  assert.deepEqual(formatImpactStats(7, {
    participants: [{ students: 18, pods: 4 }],
    heldSessions: [{ sessions: 9, attended: 13, attendanceRecords: 16 }],
  }), {
    mentors: 7,
    students: 18,
    pods: 4,
    sessions: 9,
    attendance: 81,
  });
});

test('returns zero figures when no accepted matches or attendance exist', () => {
  assert.deepEqual(formatImpactStats(2), {
    mentors: 2,
    students: 0,
    pods: 0,
    sessions: 0,
    attendance: 0,
  });
});
