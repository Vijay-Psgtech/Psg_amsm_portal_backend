import mongoose from 'mongoose';
import IndustryProblem from '../models/IndustryProblem.js';
import MentorRequest from '../models/MentorRequest.js';
import User from '../models/User.js';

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
    path: profile.path || '',
  };
}

function publicProblem(problem) {
  return problem && {
    id: problem._id.toString(),
    title: problem.title,
    dept: problem.dept,
    level: problem.level,
    source: problem.source,
    status: problem.status,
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
}

export async function getMentorDashboard(req, res, next) {
  try {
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
  } catch (error) {
    return next(error);
  }
}

export async function updateMentorRequest(req, res, next) {
  try {
    const { requestId } = req.params;
    const { status } = req.body || {};
    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentor request.' });
    }
    if (status !== 'accepted' && status !== 'declined') {
      return res.status(400).json({ message: 'Choose accept or decline for this request.' });
    }

    const request = await MentorRequest.findOne({
      _id: requestId,
      mentor: req.auth.userId,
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
    return next(error);
  }
}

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
  } catch (error) {
    return next(error);
  }
}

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
  } catch (error) {
    return next(error);
  }
}
