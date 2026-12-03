import IndustryProblem from '../models/IndustryProblem.js';
import MentorRequest from '../models/MentorRequest.js';
import User from '../models/User.js';

function publicRecentRequest(request) {
  const mentee = request.mentee;
  const mentor = request.mentor;
  const problem = request.problem;
  return {
    id: request._id.toString(),
    status: request.status,
    path: request.path,
    createdAt: request.createdAt,
    mentee: mentee ? { name: mentee.profile?.name || mentee.name, dept: mentee.profile?.dept || '' } : null,
    mentor: mentor ? { name: mentor.profile?.name || mentor.name } : null,
    problem: problem ? { title: problem.title } : null,
  };
}

export async function getCoordinatorDashboard(_req, res, next) {
  try {
    const [mentorCount, menteeCount, coordinatorCount, requestGroups, openProblems, closedProblems, recentRecords, problems] =
      await Promise.all([
        User.countDocuments({ role: 'mentor' }),
        User.countDocuments({ role: { $in: ['mentee', 'student'] } }),
        User.countDocuments({ role: 'coordinator' }),
        MentorRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        IndustryProblem.countDocuments({ status: 'open' }),
        IndustryProblem.countDocuments({ status: 'closed' }),
        MentorRequest.find()
          .sort({ createdAt: -1 })
          .limit(10)
          .populate('mentee', 'name profile')
          .populate('mentor', 'name profile')
          .populate('problem', 'title')
          .lean(),
        IndustryProblem.find().select('title dept level source status createdAt').sort({ createdAt: -1 }).limit(10).lean(),
      ]);

    const requests = Object.fromEntries(requestGroups.map(({ _id, count }) => [_id, count]));
    return res.json({
      stats: {
        mentors: mentorCount,
        mentees: menteeCount,
        coordinators: coordinatorCount,
        requests: Object.fromEntries(
          ['pending', 'accepted', 'declined', 'withdrawn'].map((status) => [status, requests[status] || 0])
        ),
        problems: { open: openProblems, closed: closedProblems },
      },
      recentRequests: recentRecords.map(publicRecentRequest),
      problems: problems.map((problem) => ({
        id: problem._id.toString(),
        title: problem.title,
        dept: problem.dept,
        level: problem.level,
        source: problem.source,
        status: problem.status,
        createdAt: problem.createdAt,
      })),
    });
  } catch (error) {
    return next(error);
  }
<<<<<<< HEAD
}
=======
}
>>>>>>> origin/main
