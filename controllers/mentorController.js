import mongoose from 'mongoose';
import IndustryProblem from '../models/IndustryProblem.js';
import MentorRequest from '../models/MentorRequest.js';
import User from '../models/User.js';

const MENTOR_FIELDS = 'name profile';
const PROBLEM_FIELDS = 'title dept level source status createdBy createdAt';
const REQUEST_STATUSES = ['pending', 'accepted'];
const MAX_SESSIONS = 4;
const DEFAULT_POD_SIZE = 5;

function publicMentor(mentor, occupied = 0) {
  const profile = mentor.profile || {};
  const podCount = Math.max(1, Number.parseInt(profile.pods, 10) || 1);
  return {
    id: mentor._id.toString(),
    name: profile.name || mentor.name,
    role: profile.role || '',
    org: profile.org || '',
    industry: profile.industry || '',
    tracks: Array.isArray(profile.tracks) ? profile.tracks : [],
    slots: Math.max(0, podCount * DEFAULT_POD_SIZE - occupied),
  };
}

function publicMentee(mentee) {
  const profile = mentee?.profile || {};
  if (!mentee?._id) return null;
  return {
    id: mentee._id.toString(),
    name: profile.name || mentee.name,
    dept: profile.dept || '',
    year: profile.year || '',
    roll: profile.roll || '',
    skills: profile.skills || '',
    project: profile.project || '',
    industries: Array.isArray(profile.industries) ? profile.industries : [],
    path: profile.path || '',
  };
}

function publicProblem(problem, occupied = 0) {
  return {
    id: problem._id.toString(),
    title: problem.title,
    dept: problem.dept,
    level: problem.level,
    source: problem.source,
    status: problem.status,
    pods: occupied,
  };
}

function publicRequest(request) {
  return {
    id: request._id.toString(),
    path: request.path,
    status: request.status,
    mentorSuggestion: request.mentorSuggestion,
    note: request.note,
    progressStep: request.progressStep,
    sessions: request.sessions || [],
    createdAt: request.createdAt,
    mentee: publicMentee(request.mentee),
    problem: request.problem?._id
      ? {
          id: request.problem._id.toString(),
          title: request.problem.title,
          dept: request.problem.dept,
          level: request.problem.level,
          source: request.problem.source,
        }
      : null,
  };
}

async function loadMentorDashboard(mentorId) {
  const [mentor, requests, problemRecords, otherMentors, acceptedCounts, problemCounts] = await Promise.all([
    User.findById(mentorId).select(MENTOR_FIELDS).lean(),
    MentorRequest.find({ mentor: mentorId, status: { $in: REQUEST_STATUSES } })
      .populate('mentee', 'name profile')
      .populate('problem', PROBLEM_FIELDS)
      .sort({ createdAt: -1 })
      .lean(),
    IndustryProblem.find({
      $or: [{ status: 'open' }, { createdBy: mentorId }],
    }).select(PROBLEM_FIELDS).sort({ createdAt: -1 }).lean(),
    User.find({
      role: 'mentor',
      'profile.consent': true,
      _id: { $ne: mentorId },
    }).select(MENTOR_FIELDS).sort({ name: 1 }).lean(),
    MentorRequest.aggregate([
      { $match: { status: 'accepted' } },
      { $group: { _id: '$mentor', count: { $sum: 1 } } },
    ]),
    MentorRequest.aggregate([
      { $match: { status: 'accepted', problem: { $ne: null } } },
      { $group: { _id: '$problem', count: { $sum: 1 } } },
    ]),
  ]);
  if (!mentor) return null;

  const mentorOccupancy = new Map(acceptedCounts.map((item) => [item._id.toString(), item.count]));
  const problemOccupancy = new Map(problemCounts.map((item) => [item._id.toString(), item.count]));
  const acceptedRequests = requests.filter((request) => request.status === 'accepted');
  const sessionNumber = Math.max(0, ...acceptedRequests.flatMap((request) => (request.sessions || []).map((session) => session.number))) + 1;

  return {
    requests: requests.map(publicRequest),
    problems: problemRecords.map((problem) => publicProblem(problem, problemOccupancy.get(problem._id.toString()) || 0)),
    mentors: otherMentors.map((item) => publicMentor(item, mentorOccupancy.get(item._id.toString()) || 0)),
    sessionNumber: Math.min(sessionNumber, MAX_SESSIONS + 1),
    podCapacity: Math.max(1, Number.parseInt(mentor.profile?.pods, 10) || 1) * DEFAULT_POD_SIZE,
    mentor: { id: mentor._id.toString(), name: mentor.profile?.name || mentor.name },
  };
}

export async function getMentorDashboard(req, res, next) {
  try {
    const dashboard = await loadMentorDashboard(req.auth.userId);
    if (!dashboard) return res.status(404).json({ message: 'Mentor profile not found.' });
    return res.json(dashboard);
  } catch (error) {
    return next(error);
  }
}

export async function respondToMentorRequest(req, res, next) {
  try {
    const { requestId } = req.params;
    const { status } = req.body;
    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentor request.' });
    }
    if (!['accepted', 'declined'].includes(status)) {
      return res.status(400).json({ message: 'Choose whether to accept or decline the request.' });
    }

    const request = await MentorRequest.findOne({
      _id: requestId,
      mentor: req.auth.userId,
      status: 'pending',
    });
    if (!request) return res.status(404).json({ message: 'Pending mentor request not found.' });

    const update = { status };
    const unset = {};
    if (status === 'accepted') {
      const mentor = await User.findById(req.auth.userId).select('profile.pods').lean();
      const podCount = Math.max(1, Number.parseInt(mentor?.profile?.pods, 10) || 1);
      const acceptedCount = await MentorRequest.countDocuments({ mentor: req.auth.userId, status: 'accepted' });
      if (acceptedCount >= podCount * DEFAULT_POD_SIZE) {
        return res.status(409).json({ message: 'Your mentee capacity is full. Decline or finish a current mentorship before accepting another request.' });
      }

      const priorRequest = await MentorRequest.findOne({ mentor: req.auth.userId, status: 'accepted' }).sort({ createdAt: -1 }).lean();
      if (priorRequest?.sessions?.length) update.sessions = priorRequest.sessions;
      update.activeMentee = request.mentee;
    } else {
      unset.activeMentee = 1;
    }
    const updatedRequest = await MentorRequest.findOneAndUpdate(
      { _id: requestId, mentor: req.auth.userId, status: 'pending' },
      { $set: update, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
      { new: true, runValidators: true }
    );
    if (!updatedRequest) {
      return res.status(409).json({ message: 'This mentor request has already been updated.' });
    }
    return res.json({ requestId: updatedRequest.id, status: updatedRequest.status });
  } catch (error) {
    return next(error);
  }
}

export async function recordMenteeProgress(req, res, next) {
  try {
    const { requestId } = req.params;
    const { progressStep } = req.body;
    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentee record.' });
    }
    if (!Number.isInteger(progressStep) || progressStep < 1 || progressStep > 4) {
      return res.status(400).json({ message: 'Choose a framework step from 1 to 4.' });
    }
    const request = await MentorRequest.findOneAndUpdate(
      { _id: requestId, mentor: req.auth.userId, status: 'accepted' },
      { $set: { progressStep } },
      { new: true, runValidators: true }
    );
    if (!request) return res.status(404).json({ message: 'Accepted mentee record not found.' });
    return res.json({ requestId: request.id, progressStep: request.progressStep });
  } catch (error) {
    return next(error);
  }
}

export async function recordMentorSession(req, res, next) {
  try {
    const acceptedRequests = await MentorRequest.find({ mentor: req.auth.userId, status: 'accepted' }).select('sessions').lean();
    if (!acceptedRequests.length) {
      return res.status(409).json({ message: 'Accept a mentee request before recording a session.' });
    }
    const sessionNumber = Math.max(0, ...acceptedRequests.flatMap((request) => (request.sessions || []).map((session) => session.number))) + 1;
    if (sessionNumber > MAX_SESSIONS) {
      return res.status(409).json({ message: 'All four mentorship sessions have already been recorded.' });
    }

    const heldAt = new Date();
    const result = await MentorRequest.updateMany(
      { mentor: req.auth.userId, status: 'accepted', 'sessions.number': { $ne: sessionNumber } },
      { $push: { sessions: { number: sessionNumber, heldAt, feedback: '' } } }
    );
    if (!result.modifiedCount) {
      return res.status(409).json({ message: 'This session was already recorded. Refresh the dashboard and try again.' });
    }
    return res.json({ sessionNumber, heldAt });
  } catch (error) {
    return next(error);
  }
}

export async function saveMentorFeedback(req, res, next) {
  try {
    const { sessionNumber, feedback } = req.body;
    if (!Number.isInteger(sessionNumber) || sessionNumber < 1 || sessionNumber > MAX_SESSIONS) {
      return res.status(400).json({ message: 'Choose a valid session for this feedback.' });
    }
    if (typeof feedback !== 'string' || !feedback.trim() || feedback.length > 2000) {
      return res.status(400).json({ message: 'Feedback must contain 1–2,000 characters.' });
    }

    const result = await MentorRequest.updateMany(
      { mentor: req.auth.userId, status: 'accepted', 'sessions.number': sessionNumber },
      { $set: { 'sessions.$[session].feedback': feedback.trim() } },
      { arrayFilters: [{ 'session.number': sessionNumber }] }
    );
    if (!result.modifiedCount) {
      return res.status(404).json({ message: 'Record a session before adding feedback.' });
    }
    return res.json({ sessionNumber, feedback: feedback.trim() });
  } catch (error) {
    return next(error);
  }
}

export async function suggestIndustryProblem(req, res, next) {
  try {
    const { title, dept } = req.body;
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 180) {
      return res.status(400).json({ message: 'Enter a problem title of 1–180 characters.' });
    }
    if (typeof dept !== 'string' || !dept.trim() || dept.trim().length > 80) {
      return res.status(400).json({ message: 'Choose a valid department.' });
    }
    const mentor = await User.findById(req.auth.userId).select('name profile').lean();
    if (!mentor) return res.status(404).json({ message: 'Mentor profile not found.' });
    const problem = await IndustryProblem.create({
      title: title.trim(),
      dept: dept.trim(),
      level: 'Intermediate',
      source: `Mentor · ${mentor.profile?.name || mentor.name}`.slice(0, 80),
      status: 'pending',
      createdBy: mentor._id,
    });
    return res.status(201).json({ problem: publicProblem(problem) });
  } catch (error) {
    return next(error);
  }
}

