import mongoose from 'mongoose';
import IndustryProblem from '../models/IndustryProblem.js';
import MentorRequest from '../models/MentorRequest.js';
import User from '../models/User.js';
import { createNotification } from '../services/notifications.js';
import { getMentorPodCapacity } from '../utils/mentorCapacity.js';

const PATH_TRACKS = { STAR: 'Career', IDEA: 'Entrepreneur', GRAD: 'Higher studies' };
const MENTOR_FIELDS = 'name profile';
const PROBLEM_FIELDS = 'title dept level source status';

function publicMentor(mentor) {
  const profile = mentor.profile || {};
  return {
    id: mentor._id.toString(),
    name: profile.name || mentor.name,
    batch: profile.batch || '',
    degree: profile.degree || '',
    studyDepartment: profile.studyDepartment || '',
    city: profile.city || '',
    linkedin: profile.linkedin || '',
    role: profile.role || '',
    org: profile.org || '',
    orgAddress: profile.orgAddress || '',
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
  };
}

function publicRequest(request) {
  if (!request) return null;
  const mentor = request.mentor;
  const problem = request.problem;
  return {
    id: request._id.toString(),
    path: request.path,
    status: request.status,
    mentorSuggestion: request.mentorSuggestion,
    note: request.note,
    progressStep: request.progressStep,
    assessment: request.assessment?.rating
      ? { rating: request.assessment.rating, updatedAt: request.assessment.updatedAt }
      : null,
    assessmentHistory: (request.assessmentHistory || []).map((item) => ({
      rating: item.rating,
      updatedAt: item.updatedAt,
    })),
    sessions: request.sessions,
    createdAt: request.createdAt,
    mentor: mentor && typeof mentor === 'object' && mentor._id ? publicMentor(mentor) : null,
    problem: problem && typeof problem === 'object' && problem._id
      ? {
          id: problem._id.toString(),
          title: problem.title,
          dept: problem.dept,
          level: problem.level,
          source: problem.source,
        }
      : null,
  };
}

async function populatedRequestQuery(query) {
  return query.populate('mentor', MENTOR_FIELDS).populate('problem', PROBLEM_FIELDS);
}

export async function getStudentDashboard(req, res, next) {
  try {
    const [mentorRecords, problems, requestRecords, acceptedCounts] = await Promise.all([
      User.find({ role: 'mentor', 'profile.approvalStatus': "approved" }).select(MENTOR_FIELDS).sort({ name: 1 }).lean(),
      IndustryProblem.find({ status: 'open' }).select(PROBLEM_FIELDS).sort({ createdAt: -1 }).lean(),
      populatedRequestQuery(MentorRequest.find({ mentee: req.auth.userId }).sort({ createdAt: -1 })),
      MentorRequest.aggregate([
        { $match: { status: 'accepted' } },
        { $group: { _id: '$mentor', count: { $sum: 1 } } },
      ]),
    ]);

    const occupiedByMentor = new Map(acceptedCounts.map((item) => [item._id.toString(), item.count]));
    const availableMentors = mentorRecords.filter((mentor) => (
      (occupiedByMentor.get(mentor._id.toString()) || 0) < getMentorPodCapacity(mentor.profile)
    ));
    const requests = requestRecords.map(publicRequest);
    return res.json({
      mentors: availableMentors.map(publicMentor),
      problems: problems.map((problem) => ({
        id: problem._id.toString(),
        title: problem.title,
        dept: problem.dept,
        level: problem.level,
        source: problem.source,
      })),
      requests,
      request: requests[0] || null,
    });
  } catch (error) {
    return next(error);
  }
}

export async function createMentorRequest(req, res, next) {
  try {
    const { mentorId, problemId, mentorSuggestion, note, path } = req.body;
    if (!Object.hasOwn(PATH_TRACKS, path)) {
      return res.status(400).json({ message: 'Choose a valid mentorship path.' });
    }
    if (typeof mentorId !== 'string' || !mongoose.isValidObjectId(mentorId)) {
      return res.status(400).json({ message: 'Choose a valid mentor.' });
    }
    if (typeof mentorSuggestion !== 'boolean' || (mentorSuggestion && problemId) || (!mentorSuggestion && !problemId)) {
      return res.status(400).json({ message: 'Choose an industry problem or ask your mentor to suggest one.' });
    }
    if (!mentorSuggestion && (typeof problemId !== 'string' || !mongoose.isValidObjectId(problemId))) {
      return res.status(400).json({ message: 'Choose a valid industry problem.' });
    }
    if (note !== undefined && (typeof note !== 'string' || note.length > 1000)) {
      return res.status(400).json({ message: 'Your note must be 1,000 characters or fewer.' });
    }

    const mentor = await User.findOne({ _id: mentorId, role: 'mentor', 'profile.approvalStatus': "approved" }).select(MENTOR_FIELDS);
    if (!mentor) return res.status(404).json({ message: 'That mentor is no longer available.' });
    if (!Array.isArray(mentor.profile?.tracks) || !mentor.profile.tracks.includes(PATH_TRACKS[path])) {
      return res.status(400).json({ message: 'That mentor does not offer the selected mentorship path.' });
    }
    const acceptedCount = await MentorRequest.countDocuments({ mentor: mentor._id, status: 'accepted' });
    if (acceptedCount >= getMentorPodCapacity(mentor.profile)) {
      return res.status(409).json({ message: "That mentor's mentee capacity is full. Choose another mentor." });
    }

    let problem = null;
    if (!mentorSuggestion) {
      problem = await IndustryProblem.findOne({ _id: problemId, status: 'open' }).select(PROBLEM_FIELDS);
      if (!problem) return res.status(404).json({ message: 'That industry problem is no longer open.' });
    }

    const request = await MentorRequest.create({
      mentee: req.auth.userId,
      mentor: mentor._id,
      problem: problem?._id || null,
      mentorSuggestion,
      path,
      note: note || '',
    });
    await request.populate('mentor', MENTOR_FIELDS);
    if (problem) await request.populate('problem', PROBLEM_FIELDS);
    await createNotification({
      user: mentor._id,
      request: request._id,
      type: 'request',
      title: 'New mentee request',
      body: 'A student sent you a mentor request. Review it in your mentor portal.',
    });
    return res.status(201).json({ request: publicRequest(request) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'You already have an active mentor request.' });
    }
    return next(error);
  }
}

export async function withdrawMentorRequest(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentor request.' });
    }
    const request = await MentorRequest.findOne({
      _id: req.params.requestId,
      mentee: req.auth.userId,
    });
    if (!request) return res.status(404).json({ message: 'Mentor request not found.' });
    if (request.status !== 'pending') {
      return res.status(409).json({ message: 'Only a pending mentor request can be withdrawn.' });
    }

    request.status = 'withdrawn';
    await request.save();
    await request.populate('mentor', MENTOR_FIELDS);
    if (request.problem) await request.populate('problem', PROBLEM_FIELDS);
    await createNotification({
      user: request.mentor._id,
      request: request._id,
      type: 'request',
      title: 'Mentee request withdrawn',
      body: 'A student withdrew their pending mentor request.',
    });
    return res.json({ request: publicRequest(request) });
  } catch (error) {
    return next(error);
  }
}
