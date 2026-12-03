import mongoose from 'mongoose';
import IndustryProblem from '../models/IndustryProblem.js';
import MentorRequest from '../models/MentorRequest.js';
import User from '../models/User.js';

<<<<<<< HEAD
const MENTEE_FIELDS = 'name profile';
const PROBLEM_FIELDS = 'title dept level source status';
const STUDENTS_PER_POD = 5;

function publicMentee(mentee) {
  const profile = mentee?.profile || {};
  return {
    id: mentee?._id?.toString(),
    name: profile.name || mentee?.name || 'Student',
    dept: profile.dept || '',
    year: profile.year || '',
=======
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
>>>>>>> origin/main
    path: profile.path || '',
  };
}

<<<<<<< HEAD
function publicProblem(problem) {
  return problem && {
=======
function publicProblem(problem, occupied = 0) {
  return {
>>>>>>> origin/main
    id: problem._id.toString(),
    title: problem.title,
    dept: problem.dept,
    level: problem.level,
    source: problem.source,
    status: problem.status,
<<<<<<< HEAD
  };
}

function publicMentorRequest(request) {
  const mentee = request.mentee;
  const problem = request.problem;
  return {
    id: request._id.toString(),
    status: request.status,
    path: request.path,
    note: request.note,
    createdAt: request.createdAt,
    progressStep: request.progressStep ?? 1,
    sessionsHeld: request.sessionsHeld ?? 0,
    feedback: request.feedback || '',
    mentee: mentee && typeof mentee === 'object' && mentee._id ? publicMentee(mentee) : null,
    problem: problem && typeof problem === 'object' && problem._id ? publicProblem(problem) : null,
  };
}

async function populatedRequest(request) {
  await request.populate('mentee', MENTEE_FIELDS);
  await request.populate('problem', PROBLEM_FIELDS);
  return request;
=======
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
>>>>>>> origin/main
}

export async function getMentorDashboard(req, res, next) {
  try {
<<<<<<< HEAD
    const [records, problems] = await Promise.all([
      MentorRequest.find({
        mentor: req.auth.userId,
        status: { $in: ['pending', 'accepted'] },
      }).sort({ createdAt: -1 }).populate('mentee', MENTEE_FIELDS).populate('problem', PROBLEM_FIELDS).lean(),
      IndustryProblem.find({ status: 'open' }).select(PROBLEM_FIELDS).sort({ createdAt: -1 }).lean(),
    ]);

    const requests = records.map(publicMentorRequest);
    const accepted = requests.filter((request) => request.status === 'accepted');
    return res.json({
      requests,
      problems: problems.map((problem) => ({
        id: problem._id.toString(),
        title: problem.title,
        dept: problem.dept,
        level: problem.level,
        source: problem.source,
      })),
      stats: {
        pendingRequests: requests.filter((request) => request.status === 'pending').length,
        activeMentees: accepted.length,
        sessionsHeld: accepted.reduce((total, request) => total + request.sessionsHeld, 0),
      },
    });
=======
    const dashboard = await loadMentorDashboard(req.auth.userId);
    if (!dashboard) return res.status(404).json({ message: 'Mentor profile not found.' });
    return res.json(dashboard);
>>>>>>> origin/main
  } catch (error) {
    return next(error);
  }
}

<<<<<<< HEAD
export async function updateMentorRequest(req, res, next) {
  try {
    const { requestId } = req.params;
    const { status } = req.body || {};
    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentor request.' });
    }
    if (status !== 'accepted' && status !== 'declined') {
      return res.status(400).json({ message: 'Choose accept or decline for this request.' });
=======
export async function respondToMentorRequest(req, res, next) {
  try {
    const { requestId } = req.params;
    const { status } = req.body;
    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentor request.' });
    }
    if (!['accepted', 'declined'].includes(status)) {
      return res.status(400).json({ message: 'Choose whether to accept or decline the request.' });
>>>>>>> origin/main
    }

    const request = await MentorRequest.findOne({
      _id: requestId,
      mentor: req.auth.userId,
<<<<<<< HEAD
    });
    if (!request) return res.status(404).json({ message: 'Mentor request not found for this account.' });
    if (request.status === status) {
      await populatedRequest(request);
      return res.json({ request: publicMentorRequest(request) });
    }
    if (request.status !== 'pending') {
      return res.status(409).json({ message: `This request is already ${request.status}.` });
    }

    if (status === 'accepted') {
      const mentor = await User.findById(req.auth.userId).select('profile.pods').lean();
      const podCount = Number(mentor?.profile?.pods);
      const podCapacity = Number.isInteger(podCount) && podCount >= 1 && podCount <= 2
        ? podCount * STUDENTS_PER_POD
        : STUDENTS_PER_POD;
      const activeMentees = await MentorRequest.countDocuments({
        mentor: req.auth.userId,
        status: 'accepted',
      });
      if (activeMentees >= podCapacity) {
        return res.status(409).json({ message: `Your ${podCapacity}-student pod capacity is full. Decline or finish an existing pairing before accepting another.` });
      }
    }

    const update = status === 'declined'
      ? { $set: { status }, $unset: { activeMentee: 1 } }
      : { $set: { status } };
    const updatedRequest = await MentorRequest.findOneAndUpdate(
      { _id: requestId, mentor: req.auth.userId, status: 'pending' },
      update,
      { returnDocument: 'after', runValidators: true }
    );

    if (!updatedRequest) {
      const currentRequest = await MentorRequest.findOne({ _id: requestId, mentor: req.auth.userId });
      if (!currentRequest) return res.status(404).json({ message: 'Mentor request not found for this account.' });
      if (currentRequest.status !== status) {
        return res.status(409).json({ message: `This request is already ${currentRequest.status}.` });
      }
      await populatedRequest(currentRequest);
      return res.json({ request: publicMentorRequest(currentRequest) });
    }

    await populatedRequest(updatedRequest);
    return res.json({ request: publicMentorRequest(updatedRequest) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'This mentee already has an active mentor request.' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: 'The mentor request could not be updated with these values.' });
    }
=======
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
>>>>>>> origin/main
    return next(error);
  }
}

<<<<<<< HEAD
export async function updateMenteeProgress(req, res, next) {
  try {
    const { menteeId } = req.params;
    const { step } = req.body || {};
    if (!mongoose.isValidObjectId(menteeId)) {
      return res.status(400).json({ message: 'Choose a valid mentee.' });
    }
    if (!Number.isInteger(step) || step < 1 || step > 4) {
      return res.status(400).json({ message: 'Progress step must be a number from 1 to 4.' });
    }

    const request = await MentorRequest.findOne({
      mentor: req.auth.userId,
      mentee: menteeId,
      status: 'accepted',
    });
    if (!request) return res.status(404).json({ message: 'Accepted mentee pairing not found.' });

    request.progressStep = step;
    await request.save();
    await populatedRequest(request);
    return res.json({ request: publicMentorRequest(request) });
=======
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
>>>>>>> origin/main
  } catch (error) {
    return next(error);
  }
}

<<<<<<< HEAD
export async function recordMenteeSession(req, res, next) {
  try {
    const { menteeId } = req.params;
    const { feedback } = req.body || {};
    if (!mongoose.isValidObjectId(menteeId)) {
      return res.status(400).json({ message: 'Choose a valid mentee.' });
    }
    if (feedback !== undefined && (typeof feedback !== 'string' || feedback.length > 1000)) {
      return res.status(400).json({ message: 'Feedback must be 1,000 characters or fewer.' });
    }

    const request = await MentorRequest.findOne({
      mentor: req.auth.userId,
      mentee: menteeId,
      status: 'accepted',
    });
    if (!request) return res.status(404).json({ message: 'Accepted mentee pairing not found.' });
    if ((request.sessionsHeld ?? 0) >= 4) {
      return res.status(409).json({ message: 'All four sessions have already been recorded for this mentee.' });
    }

    request.sessionsHeld = (request.sessionsHeld ?? 0) + 1;
    if (feedback !== undefined) request.feedback = feedback.trim();
    await request.save();
    await populatedRequest(request);
    return res.json({ request: publicMentorRequest(request) });
=======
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
>>>>>>> origin/main
  } catch (error) {
    return next(error);
  }
}
<<<<<<< HEAD
=======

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
      status: 'open',
      createdBy: mentor._id,
    });
    return res.status(201).json({ problem: publicProblem(problem) });
  } catch (error) {
    return next(error);
  }
}

>>>>>>> origin/main
