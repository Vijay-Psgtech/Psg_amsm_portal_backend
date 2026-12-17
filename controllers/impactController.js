import User from '../models/User.js';
import MentorRequest from '../models/MentorRequest.js';
import { formatImpactStats } from '../utils/impactStats.js';

const ACCEPTED_REQUEST_STATS = [
  { $match: { status: 'accepted' } },
  {
    $facet: {
      participants: [
        {
          $group: {
            _id: null,
            students: { $addToSet: '$mentee' },
            mentors: { $addToSet: '$mentor' },
          },
        },
        {
          $project: {
            _id: 0,
            students: { $size: '$students' },
            pods: { $size: '$mentors' },
          },
        },
      ],
      heldSessions: [
        { $unwind: '$sessions' },
        { $match: { 'sessions.heldAt': { $ne: null } } },
        {
          $group: {
            _id: { mentor: '$mentor', number: '$sessions.number' },
            attended: {
              $sum: { $cond: [{ $eq: ['$sessions.attendance', 'attended'] }, 1, 0] },
            },
            attendanceRecords: {
              $sum: {
                $cond: [
                  { $in: ['$sessions.attendance', ['attended', 'absent']] },
                  1,
                  0,
                ],
              },
            },
          },
        },
        {
          $group: {
            _id: null,
            sessions: { $sum: 1 },
            attended: { $sum: '$attended' },
            attendanceRecords: { $sum: '$attendanceRecords' },
          },
        },
        { $project: { _id: 0, sessions: 1, attended: 1, attendanceRecords: 1 } },
      ],
    },
  },
];

export async function getImpactStats(_req, res, next) {
  try {
    const [approvedMentors, mentees, [aggregate = {}]] = await Promise.all([
      User.countDocuments({ role: 'mentor', 'profile.approvalStatus': 'approved' }),
      User.countDocuments({ role: 'mentee' }),
      MentorRequest.aggregate(ACCEPTED_REQUEST_STATS),
    ]);

    return res.json(formatImpactStats(approvedMentors, mentees, aggregate));
  } catch (error) {
    return next(error);
  }
}
