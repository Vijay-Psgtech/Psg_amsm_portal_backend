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

function publicMenteeRequest(request) {
  const mentor = request.mentor;
  return {
    id: request._id.toString(),
    status: request.status,
    path: request.path,
    progressStep: request.progressStep,
    mentor: mentor ? { name: mentor.profile?.name || mentor.name } : null,
    assessment: request.assessment?.rating
      ? { rating: request.assessment.rating, updatedAt: request.assessment.updatedAt }
      : null,
    sessions: (request.sessions || []).map((session) => ({
      number: session.number,
      scheduledAt: session.scheduledAt,
      timezone: session.timezone,
      meetingUrl: session.meetingUrl,
      cancelledAt: session.cancelledAt,
      heldAt: session.heldAt,
      attendance: session.attendance,
    })),
  };
}

export async function getCoordinatorDashboard(req, res, next) {
  try {
    const department = req.auth.assignedDepartment;
    const studentRecords = await User.find({
      role: { $in: ['mentee', 'student'] },
      'profile.dept': department,
    })
      .select('name profile.name profile.roll profile.dept profile.year profile.email')
      .sort({ 'profile.name': 1, name: 1 })
      .lean();
    const menteeIds = studentRecords.map((student) => student._id);

    const [
      requestGroups,
      requestRecords,
      pendingProblems,
      openProblems,
      closedProblems,
      archivedProblems,
      problemRecords,
    ] = await Promise.all([
      MentorRequest.aggregate([
        { $match: { mentee: { $in: menteeIds } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      MentorRequest.find({ mentee: { $in: menteeIds } })
        .sort({ createdAt: -1 })
        .populate('mentee', 'name profile')
        .populate('mentor', 'name profile')
        .populate('problem', 'title')
        .lean(),
      IndustryProblem.countDocuments({ dept: department, status: 'pending' }),
      IndustryProblem.countDocuments({ dept: department, status: 'open' }),
      IndustryProblem.countDocuments({ dept: department, status: 'closed' }),
      IndustryProblem.countDocuments({ dept: department, status: 'archived' }),
      IndustryProblem.find({ dept: department })
        .select('title dept level source status createdAt reviewedAt createdBy')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const requestCounts = Object.fromEntries(requestGroups.map(({ _id, count }) => [_id, count]));
    const requestsByMentee = new Map();
    for (const request of requestRecords) {
      const menteeId = request.mentee?._id?.toString();
      if (!menteeId) continue;
      const list = requestsByMentee.get(menteeId) || [];
      list.push(publicMenteeRequest(request));
      requestsByMentee.set(menteeId, list);
    }

    return res.json({
      department,
      stats: {
        mentees: studentRecords.length,
        requests: Object.fromEntries(
          ['pending', 'accepted', 'declined', 'withdrawn'].map((status) => [status, requestCounts[status] || 0])
        ),
        problems: {
          pending: pendingProblems,
          open: openProblems,
          closed: closedProblems,
          archived: archivedProblems,
        },
      },
      mentees: studentRecords.map((student) => ({
        id: student._id.toString(),
        name: student.profile?.name || student.name,
        roll: student.profile?.roll || '',
        dept: student.profile?.dept || '',
        year: student.profile?.year || '',
        email: student.profile?.email || student.email || '',
        requests: requestsByMentee.get(student._id.toString()) || [],
      })),
      recentRequests: requestRecords.slice(0, 10).map(publicRecentRequest),
      problems: problemRecords.map((problem) => ({
        id: problem._id.toString(),
        title: problem.title,
        dept: problem.dept,
        level: problem.level,
        source: problem.source,
        status: problem.status,
        createdAt: problem.createdAt,
        reviewedAt: problem.reviewedAt,
        manageable: problem.createdBy?.toString() === req.auth.userId,
      })),
    });
  } catch (error) {
    return next(error);
  }
}
