import mongoose from 'mongoose';
import IndustryProblem from '../models/IndustryProblem.js';
import MentorMessage from '../models/MentorMessage.js';
import MentorRequest from '../models/MentorRequest.js';
import User from '../models/User.js';
import { DEPARTMENTS } from '../utils/departments.js';

function publicMentorReview(mentor) {
  const profile = mentor.profile || {};
  const review = profile.hodReview?.department === profile.studyDepartment
    && ['yes', 'no'].includes(profile.hodReview?.decision)
    ? profile.hodReview
    : null;
  return {
    id: mentor._id.toString(),
    name: profile.name || mentor.name,
    email: profile.email || mentor.email || '',
    gender: profile.gender || '',
    mobile: profile.mobile || '',
    city: profile.city || '',
    linkedin: profile.linkedin || '',
    studyDepartment: profile.studyDepartment || '',
    degree: profile.degree || '',
    batch: profile.batch || '',
    currentRole: profile.role || '',
    organization: profile.org || '',
    organizationAddress: profile.orgAddress || '',
    industry: profile.industry || '',
    experience: profile.experience || '',
    expertise: profile.expertise || '',
    bio: profile.bio || '',
    enterpriseName: profile.enterpriseName || '',
    enterpriseAddress: profile.enterpriseAddress || '',
    yearEstablished: profile.yearEstablished || '',
    domains: [profile.domain1, profile.domain2, profile.domain3].filter(Boolean),
    entrepreneurBio: profile.entrepreneurBio || '',
    tracks: Array.isArray(profile.tracks) ? profile.tracks : [],
    pods: profile.pods || '',
    format: profile.format || '',
    slots: Array.isArray(profile.slots) ? profile.slots : [],
    timezone: profile.timezone || '',
    problem: profile.problem || '',
    recommendation: review?.decision || null,
    reviewedAt: review?.reviewedAt || null,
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
    mentorSuggestion: request.mentorSuggestion,
    note: request.note || '',
    progressStep: request.progressStep,
    mentor: mentor ? { name: mentor.profile?.name || mentor.name } : null,
    problem: request.problem
      ? {
          title: request.problem.title,
          dept: request.problem.dept || '',
          level: request.problem.level || '',
          source: request.problem.source || '',
        }
      : null,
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
      .select('name profile.name profile.gender profile.roll profile.dept profile.year profile.email profile.mobile profile.tutor profile.path profile.paths profile.industries profile.help profile.skills profile.project profile.format profile.frequency')
      .sort({ 'profile.name': 1, name: 1 })
      .lean();
    const menteeIds = studentRecords.map((student) => student._id);

    const [
      mentorReviewRecords,
      requestGroups,
      requestRecords,
      pendingProblems,
      openProblems,
      closedProblems,
      archivedProblems,
      problemRecords,
    ] = await Promise.all([
      req.auth.isHod
        ? User.find({
            role: 'mentor',
            'profile.studyDepartment': department,
            'profile.approvalStatus': { $ne: 'approved' },
          })
            .select('name email profile')
            .sort({ 'profile.name': 1, name: 1 })
            .lean()
        : Promise.resolve([]),
      MentorRequest.aggregate([
        { $match: { mentee: { $in: menteeIds } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      MentorRequest.find({ mentee: { $in: menteeIds } })
        .sort({ createdAt: -1 })
        .populate('mentee', 'name profile')
        .populate('mentor', 'name profile')
        .populate('problem', 'title dept level source')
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
      canReviewMentors: Boolean(req.auth.isHod),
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
        gender: student.profile?.gender || '',
        mobile: student.profile?.mobile || '',
        tutor: student.profile?.tutor || '',
        paths: Array.isArray(student.profile?.paths) && student.profile.paths.length
          ? student.profile.paths
          : student.profile?.path
            ? [student.profile.path]
            : [],
        industries: Array.isArray(student.profile?.industries) ? student.profile.industries : [],
        guidance: Array.isArray(student.profile?.help) ? student.profile.help : [],
        skills: student.profile?.skills || '',
        project: student.profile?.project || '',
        format: student.profile?.format || '',
        frequency: student.profile?.frequency || '',
        requests: requestsByMentee.get(student._id.toString()) || [],
      })),
      mentorReviews: mentorReviewRecords.map(publicMentorReview),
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

export async function getDepartmentConversation(req, res, next) {
  try {
    const { requestId } = req.params;
    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentorship.' });
    }

    const request = await MentorRequest.findOne({ _id: requestId, status: 'accepted' })
      .populate('mentee', 'name profile')
      .populate('mentor', 'name profile')
      .lean();
    if (!request || request.mentee?.profile?.dept !== req.auth.assignedDepartment) {
      return res.status(404).json({ message: 'Accepted mentorship not found in your department.' });
    }

    const messages = await MentorMessage.find({ request: request._id })
      .populate('sender', 'name profile')
      .sort({ createdAt: 1 })
      .lean();

    return res.json({
      conversation: {
        menteeName: request.mentee.profile?.name || request.mentee.name,
        mentorName: request.mentor?.profile?.name || request.mentor?.name || 'Mentor',
      },
      messages: messages.map((message) => ({
        id: message._id.toString(),
        senderName: message.sender?.profile?.name || message.sender?.name || 'Former participant',
        body: message.body,
        createdAt: message.createdAt,
      })),
    });
  } catch (error) {
    return next(error);
  }
}

export async function reviewDepartmentMentor(req, res, next) {
  try {
    if (req.auth?.isHod !== true) {
      return res.status(403).json({ message: 'Only the department HoD can submit a mentor recommendation.' });
    }
    const { mentorId } = req.params;
    const { decision } = req.body || {};
    if (!mongoose.isValidObjectId(mentorId)) {
      return res.status(400).json({ message: 'Choose a valid mentor profile.' });
    }
    if (!['yes', 'no'].includes(decision)) {
      return res.status(400).json({ message: 'Choose yes or no for the HoD recommendation.' });
    }

    const mentor = await User.findOne({
      _id: mentorId,
      role: 'mentor',
      'profile.studyDepartment': req.auth.assignedDepartment,
      'profile.approvalStatus': { $ne: 'approved' },
    }).select('profile');
    if (!mentor) {
      return res.status(404).json({ message: 'Mentor profile not found in your department.' });
    }

    const reviewedAt = new Date();
    mentor.profile = {
      ...(mentor.profile || {}),
      hodReview: {
        decision,
        department: req.auth.assignedDepartment,
        reviewerId: req.auth.userId,
        reviewedAt,
      },
    };
    mentor.markModified('profile');
    await mentor.save();

    return res.json({
      review: {
        mentorId: mentor._id.toString(),
        decision,
        reviewedAt,
      },
    });
  } catch (error) {
    return next(error);
  }
}
