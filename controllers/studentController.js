import mongoose from 'mongoose';
import IndustryProblem from '../models/IndustryProblem.js';
import MentorRequest from '../models/MentorRequest.js';
import User from '../models/User.js';

const PATH_TRACKS = { STAR: 'Career', IDEA: 'Entrepreneur', GRAD: 'Higher studies' };
const MENTOR_FIELDS = 'name profile';
const PROBLEM_FIELDS = 'title dept level source status';

function publicMentor(mentor) {
  const profile = mentor.profile || {};
  return {
    id: mentor._id.toString(),
    name: profile.name || mentor.name,
    role: profile.role || '',
    org: profile.org || '',
    industry: profile.industry || '',
    tracks: Array.isArray(profile.tracks) ? profile.tracks : [],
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
<<<<<<< HEAD
    progressStep: request.progressStep ?? 1,
    sessionsHeld: request.sessionsHeld ?? 0,
    feedback: request.feedback || '',
    mentorSuggestion: request.mentorSuggestion,
    note: request.note,
=======
    mentorSuggestion: request.mentorSuggestion,
    note: request.note,
    progressStep: request.progressStep,
    sessions: request.sessions,
>>>>>>> origin/main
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
    const [mentorRecords, problems, requestRecord] = await Promise.all([
<<<<<<< HEAD
      User.find({
        role: 'mentor',
        'profile.consent': true,
        'profile.approvalStatus': 'approved',
      }).select(MENTOR_FIELDS).sort({ name: 1 }).lean(),
=======
      User.find({ role: 'mentor', 'profile.consent': true }).select(MENTOR_FIELDS).sort({ name: 1 }).lean(),
>>>>>>> origin/main
      IndustryProblem.find({ status: 'open' }).select(PROBLEM_FIELDS).sort({ createdAt: -1 }).lean(),
      populatedRequestQuery(MentorRequest.findOne({ mentee: req.auth.userId }).sort({ createdAt: -1 })),
    ]);

    return res.json({
      mentors: mentorRecords.map(publicMentor),
      problems: problems.map((problem) => ({
        id: problem._id.toString(),
        title: problem.title,
        dept: problem.dept,
        level: problem.level,
        source: problem.source,
      })),
      request: publicRequest(requestRecord),
    });
  } catch (error) {
    return next(error);
  }
}

export async function createMentorRequest(req, res, next) {
  try {
<<<<<<< HEAD
    const { mentorId, problemId, mentorSuggestion, note, path } = req.body || {};
=======
    const { mentorId, problemId, mentorSuggestion, note, path } = req.body;
>>>>>>> origin/main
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

<<<<<<< HEAD
    const mentor = await User.findOne({
      _id: mentorId,
      role: 'mentor',
      'profile.consent': true,
      'profile.approvalStatus': 'approved',
    }).select(MENTOR_FIELDS);
=======
    const mentor = await User.findOne({ _id: mentorId, role: 'mentor', 'profile.consent': true }).select(MENTOR_FIELDS);
>>>>>>> origin/main
    if (!mentor) return res.status(404).json({ message: 'That mentor is no longer available.' });
    if (!Array.isArray(mentor.profile?.tracks) || !mentor.profile.tracks.includes(PATH_TRACKS[path])) {
      return res.status(400).json({ message: 'That mentor does not offer the selected mentorship path.' });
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
      activeMentee: req.auth.userId,
    });
    await request.populate('mentor', MENTOR_FIELDS);
    if (problem) await request.populate('problem', PROBLEM_FIELDS);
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
    request.activeMentee = undefined;
    await request.save();
    await request.populate('mentor', MENTOR_FIELDS);
    if (request.problem) await request.populate('problem', PROBLEM_FIELDS);
    return res.json({ request: publicRequest(request) });
  } catch (error) {
    return next(error);
  }
}
