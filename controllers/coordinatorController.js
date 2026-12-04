import IndustryProblem from '../models/IndustryProblem.js';
import MentorRequest from '../models/MentorRequest.js';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { DEPARTMENTS } from '../utils/departments.js';

const HOD_ROLE = 'Head of Department (HOD)';

function publicDepartmentMentor(mentor) {
  const profile = mentor.profile || {};
  return {
    id: mentor._id.toString(),
    name: profile.name || mentor.name,
    email: profile.email || mentor.email,
    departmentStudied: profile.departmentStudied || '',
    batch: profile.batch || '',
    degree: profile.degree || '',
    mobile: profile.mobile || '',
    city: profile.city || '',
    linkedin: profile.linkedin || '',
    role: profile.role || '',
    org: profile.org || '',
    industry: profile.industry || '',
    experience: profile.experience || '',
    expertise: profile.expertise || '',
    bio: profile.bio || '',
    tracks: profile.tracks || [],
    pods: profile.pods || '',
    format: profile.format || '',
    slots: profile.slots || [],
    timezone: profile.timezone || '',
    problem: profile.problem || '',
    hodReview: profile.hodReview?.decision || '',
    hodReviewedAt: profile.hodReview?.reviewedAt || null,
  };
}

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
      mentorRecords,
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
      req.auth.programRole === HOD_ROLE
        ? User.find({
            role: 'mentor',
            'profile.departmentStudied': department,
            'profile.approvalStatus': 'pending',
          })
            .select('name email profile.name profile.departmentStudied profile.batch profile.degree profile.mobile profile.city profile.linkedin profile.role profile.org profile.industry profile.experience profile.expertise profile.bio profile.tracks profile.pods profile.format profile.slots profile.timezone profile.problem profile.hodReview')
            .sort({ createdAt: -1 })
            .lean()
        : Promise.resolve([]),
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
      mentorReviewEnabled: req.auth.programRole === HOD_ROLE,
      mentors: mentorRecords.map(publicDepartmentMentor),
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

export async function reviewDepartmentMentor(req, res, next) {
  try {
    if (req.auth.programRole !== HOD_ROLE) {
      return res.status(403).json({ message: 'A Head of Department account is required to review mentors.' });
    }
    if (!mongoose.isValidObjectId(req.params.mentorId)) {
      return res.status(400).json({ message: 'Choose a valid mentor profile.' });
    }
    const { decision } = req.body || {};
    if (!['yes', 'no'].includes(decision)) {
      return res.status(400).json({ message: 'Choose yes or no for this mentor recommendation.' });
    }
    if (!DEPARTMENTS.includes(req.auth.assignedDepartment)) {
      return res.status(403).json({ message: 'Your HOD account must have a valid assigned department.' });
    }

    const mentor = await User.findOne({
      _id: req.params.mentorId,
      role: 'mentor',
      'profile.departmentStudied': req.auth.assignedDepartment,
    });
    if (!mentor) return res.status(404).json({ message: 'Mentor profile not found in your department.' });
    if (mentor.profile?.approvalStatus !== 'pending') {
      return res.status(409).json({ message: 'The principal has already made the final decision for this mentor.' });
    }

    mentor.profile = {
      ...(mentor.profile || {}),
      hodReview: {
        decision,
        reviewerId: req.auth.userId,
        reviewedAt: new Date(),
      },
    };
    mentor.markModified('profile');
    await mentor.save();
    return res.json({ mentor: publicDepartmentMentor(mentor) });
  } catch (error) {
    return next(error);
  }
}
