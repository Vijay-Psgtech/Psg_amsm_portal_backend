import mongoose from 'mongoose';
import IndustryProblem from '../models/IndustryProblem.js';
import MentorRequest from '../models/MentorRequest.js';
import User from '../models/User.js';
import { createNotification } from '../services/notifications.js';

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
    gender: profile.gender || '',
    dept: profile.dept || '',
    year: profile.year || '',
    roll: profile.roll || '',
    skills: profile.skills || '',
    project: profile.project || '',
    industries: Array.isArray(profile.industries) ? profile.industries : [],
    path: profile.path || '',
    help: Array.isArray(profile.help) ? profile.help : [],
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

function publicRequest(request, includePrivateNotes = false) {
  const assessment = request.assessment?.rating
    ? {
        rating: request.assessment.rating,
        updatedAt: request.assessment.updatedAt,
        ...(includePrivateNotes ? { notes: request.assessment.notes || '' } : {}),
      }
    : null;
  return {
    id: request._id.toString(),
    path: request.path,
    status: request.status,
    mentorSuggestion: request.mentorSuggestion,
    note: request.note,
    progressStep: request.progressStep,
    assessment,
    assessmentHistory: (request.assessmentHistory || []).map((item) => ({
      rating: item.rating,
      updatedAt: item.updatedAt,
      ...(includePrivateNotes ? { notes: item.notes || '' } : {}),
    })),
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
      .sort({ createdAt: 1 })
      .lean(),
    IndustryProblem.find({
      $or: [{ status: 'open' }, { createdBy: mentorId }],
    }).select(PROBLEM_FIELDS).sort({ createdAt: -1 }).lean(),
    User.find({
      role: 'mentor',
      'profile.approvalStatus': "approved",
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
  const sessionNumber = Math.max(
    0,
    ...acceptedRequests.flatMap((request) => (request.sessions || [])
      .filter((session) => session.heldAt)
      .map((session) => session.number))
  ) + 1;

  return {
    requests: requests.map((request) => publicRequest(request, true)),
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
    if (status === 'accepted') {
      const mentor = await User.findById(req.auth.userId).select('profile.pods').lean();
      const podCount = Math.max(1, Number.parseInt(mentor?.profile?.pods, 10) || 1);
      const acceptedCount = await MentorRequest.countDocuments({ mentor: req.auth.userId, status: 'accepted' });
      if (acceptedCount >= podCount * DEFAULT_POD_SIZE) {
        return res.status(409).json({ message: 'Your mentee capacity is full. Decline or finish a current mentorship before accepting another request.' });
      }

      const priorRequest = await MentorRequest.findOne({ mentor: req.auth.userId, status: 'accepted' }).sort({ createdAt: -1 }).lean();
      if (priorRequest?.sessions?.length) update.sessions = priorRequest.sessions;
    }
    const updatedRequest = await MentorRequest.findOneAndUpdate(
      { _id: requestId, mentor: req.auth.userId, status: 'pending' },
      { $set: update },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updatedRequest) {
      return res.status(409).json({ message: 'This mentor request has already been updated.' });
    }
    await createNotification({
      user: updatedRequest.mentee,
      request: updatedRequest._id,
      type: 'request',
      title: status === 'accepted' ? 'Mentor request accepted' : 'Mentor request declined',
      body: status === 'accepted'
        ? 'Your mentor accepted your request. Check the portal for next steps.'
        : 'Your mentor declined this request. You can request another mentor.',
    });
    return res.json({ requestId: updatedRequest.id, status: updatedRequest.status });
  } catch (error) {
    return next(error);
  }
}

export async function saveMenteeAssessment(req, res, next) {
  try {
    const { requestId } = req.params;
    const { rating, notes } = req.body;
    if (!mongoose.isValidObjectId(requestId)) {
      return res.status(400).json({ message: 'Choose a valid mentee record.' });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Choose an assessment rating from 1 to 5.' });
    }
    if (typeof notes !== 'string' || notes.length > 2000) {
      return res.status(400).json({ message: 'Private notes must be 2,000 characters or fewer.' });
    }
    const updatedAt = new Date();
    const request = await MentorRequest.findOneAndUpdate(
      { _id: requestId, mentor: req.auth.userId, status: 'accepted' },
      {
        $set: { 'assessment.rating': rating, 'assessment.notes': notes.trim(), 'assessment.updatedAt': updatedAt },
        $push: { assessmentHistory: { rating, notes: notes.trim(), updatedAt } },
      },
      { returnDocument: 'after', runValidators: true }
    );
    if (!request) return res.status(404).json({ message: 'Accepted mentee record not found.' });
    await createNotification({
      user: request.mentee,
      request: request._id,
      type: 'assessment',
      title: 'Mentor assessment updated',
      body: `Your mentor updated your assessment to ${rating} out of 5.`,
    });
    return res.json({ requestId: request.id, assessment: { rating, updatedAt } });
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

export async function scheduleMentorSession(req, res, next) {
  try {
    const { sessionNumber, scheduledAt, timezone, meetingUrl } = req.body;
    if (!Number.isInteger(sessionNumber) || sessionNumber < 1 || sessionNumber > MAX_SESSIONS) {
      return res.status(400).json({ message: 'Choose a valid session from 1 to 4.' });
    }
    const startsAt = new Date(scheduledAt);
    if (!scheduledAt || Number.isNaN(startsAt.getTime()) || startsAt <= new Date()) {
      return res.status(400).json({ message: 'Choose a future session date and time.' });
    }
    if (typeof timezone !== 'string' || !timezone.trim() || timezone.length > 80) {
      return res.status(400).json({ message: 'Choose a valid session timezone.' });
    }
    try {
      new Intl.DateTimeFormat('en', { timeZone: timezone }).format(startsAt);
    } catch {
      return res.status(400).json({ message: 'Choose a valid IANA timezone.' });
    }
    if (typeof meetingUrl !== 'string' || meetingUrl.length > 2048) {
      return res.status(400).json({ message: 'Enter a valid meeting link.' });
    }
    let parsedUrl;
    try {
      parsedUrl = new URL(meetingUrl.trim());
    } catch {
      return res.status(400).json({ message: 'Enter a valid meeting link.' });
    }
    if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
      return res.status(400).json({ message: 'Meeting links must use HTTP or HTTPS.' });
    }

    const acceptedRequests = await MentorRequest.find({ mentor: req.auth.userId, status: 'accepted' });
    if (!acceptedRequests.length) {
      return res.status(409).json({ message: 'Accept a mentee request before scheduling a session.' });
    }
    const nextSessionNumber = Math.max(
      0,
      ...acceptedRequests.flatMap((request) => request.sessions.filter((session) => session.heldAt).map((session) => session.number))
    ) + 1;
    if (sessionNumber !== nextSessionNumber) {
      return res.status(409).json({ message: `Schedule the next unrecorded session, Session ${nextSessionNumber}.` });
    }
    for (const request of acceptedRequests) {
      const session = request.sessions.find((item) => item.number === sessionNumber);
      if (session?.heldAt) {
        return res.status(409).json({ message: 'This session has already been recorded.' });
      }
    }
    const reminderTimezone = timezone.trim();
    const normalizedMeetingUrl = parsedUrl.toString();
    await Promise.all(acceptedRequests.map(async (request) => {
      const session = request.sessions.find((item) => item.number === sessionNumber);
      const scheduleChanged = !session?.scheduledAt
        || session.scheduledAt.getTime() !== startsAt.getTime()
        || session.timezone !== reminderTimezone
        || session.meetingUrl !== normalizedMeetingUrl
        || Boolean(session.cancelledAt);
      if (session) {
        if (session.scheduledAt && scheduleChanged) {
          session.scheduleHistory.push({
            scheduledAt: session.scheduledAt,
            timezone: session.timezone,
            meetingUrl: session.meetingUrl,
            changedAt: new Date(),
          });
        }
        session.scheduledAt = startsAt;
        session.timezone = reminderTimezone;
        session.meetingUrl = parsedUrl.toString();
        session.cancelledAt = null;
        session.cancellationNote = '';
      } else {
        request.sessions.push({
          number: sessionNumber,
          scheduledAt: startsAt,
          timezone: reminderTimezone,
          meetingUrl: normalizedMeetingUrl,
        });
      }
      await request.save();
      if (scheduleChanged) {
        await createNotification({
          user: request.mentee,
          request: request._id,
          type: 'session',
          title: `Session ${sessionNumber} scheduled`,
          body: `Your mentor scheduled Session ${sessionNumber}. Open your progress page for the time and meeting link.`,
        });
      }
    }));
    return res.json({ sessionNumber, scheduledAt: startsAt, timezone: reminderTimezone, meetingUrl: normalizedMeetingUrl });
  } catch (error) {
    return next(error);
  }
}

export async function cancelMentorSession(req, res, next) {
  try {
    const sessionNumber = Number(req.params.sessionNumber);
    const { note = '' } = req.body;
    if (!Number.isInteger(sessionNumber) || sessionNumber < 1 || sessionNumber > MAX_SESSIONS) {
      return res.status(400).json({ message: 'Choose a valid session from 1 to 4.' });
    }
    if (typeof note !== 'string' || note.length > 500) {
      return res.status(400).json({ message: 'Cancellation note must be 500 characters or fewer.' });
    }
    const requests = await MentorRequest.find({ mentor: req.auth.userId, status: 'accepted' });
    if (!requests.length) return res.status(404).json({ message: 'No accepted mentees were found.' });
    const sessions = requests.map((request) => ({
      request,
      session: request.sessions.find((item) => item.number === sessionNumber),
    }));
    if (sessions.some(({ session }) => !session?.scheduledAt || session.heldAt)) {
      return res.status(409).json({ message: 'Only a scheduled, unheld session can be cancelled.' });
    }
    const cancelledAt = new Date();
    await Promise.all(sessions.map(async ({ request, session }) => {
      session.cancelledAt = cancelledAt;
      session.cancellationNote = note.trim();
      await request.save();
      await createNotification({
        user: request.mentee,
        request: request._id,
        type: 'session',
        title: `Session ${sessionNumber} cancelled`,
        body: note.trim() || `Your mentor cancelled Session ${sessionNumber}. Check the portal for an updated schedule.`,
      });
    }));
    return res.json({ sessionNumber, cancelledAt, note: note.trim() });
  } catch (error) {
    return next(error);
  }
}

export async function recordMentorSession(req, res, next) {
  try {
    const { sessionNumber, attendedRequestIds } = req.body;
    if (!Number.isInteger(sessionNumber) || sessionNumber < 1 || sessionNumber > MAX_SESSIONS) {
      return res.status(400).json({ message: 'Choose a valid session from 1 to 4.' });
    }
    if (!Array.isArray(attendedRequestIds) || attendedRequestIds.some((id) => !mongoose.isValidObjectId(id))) {
      return res.status(400).json({ message: 'Provide the attendance list for this session.' });
    }
    const acceptedRequests = await MentorRequest.find({ mentor: req.auth.userId, status: 'accepted' });
    if (!acceptedRequests.length) {
      return res.status(409).json({ message: 'Accept a mentee request before recording a session.' });
    }
    const acceptedIds = new Set(acceptedRequests.map((request) => request.id));
    if (attendedRequestIds.some((id) => !acceptedIds.has(id))) {
      return res.status(400).json({ message: 'Attendance contains a mentee outside your pod.' });
    }
    const sessionRecords = acceptedRequests.map((request) => ({
      request,
      session: request.sessions.find((item) => item.number === sessionNumber),
    }));
    if (sessionRecords.some(({ session }) => !session?.scheduledAt || session.cancelledAt)) {
      return res.status(409).json({ message: 'Schedule this session before recording attendance.' });
    }
    if (sessionRecords.some(({ session }) => session.heldAt)) {
      return res.status(409).json({ message: 'This session has already been recorded.' });
    }
    if (sessionRecords.some(({ session }) => session.scheduledAt > new Date())) {
      return res.status(409).json({ message: 'You can record attendance after the scheduled session time.' });
    }
    const attended = new Set(attendedRequestIds);
    const heldAt = new Date();
    await Promise.all(sessionRecords.map(async ({ request, session }) => {
      session.heldAt = heldAt;
      session.attendance = attended.has(request.id) ? 'attended' : 'absent';
      await request.save();
    }));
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
      status: 'open',
      createdBy: mentor._id,
    });
    return res.status(201).json({ problem: publicProblem(problem) });
  } catch (error) {
    return next(error);
  }
}

