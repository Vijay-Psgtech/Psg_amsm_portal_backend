import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import path from 'node:path';
import User from '../models/User.js';
import { getResumeStorageDir, isValidResumeStorageName } from '../utils/resumeStorage.js';

const MENTOR_PROFILE_FIELDS = [
  'name',
  'batch',
  'degree',
  'email',
  'mobile',
  'city',
  'linkedin',
  'role',
  'org',
  'industry',
  'experience',
  'expertise',
  'bio',
  'tracks',
  'pods',
  'format',
  'slots',
  'timezone',
  'problem',
  'consent',
];

function publicMentor(mentor) {
  const profile = mentor.profile || {};
  return {
    id: mentor._id.toString(),
    approvalStatus: profile.approvalStatus || 'pending',
    createdAt: mentor.createdAt,
    profile: Object.fromEntries(MENTOR_PROFILE_FIELDS.map((field) => [field, profile[field] ?? ''])),
    resume: mentor.resume
      ? {
          originalName: mentor.resume.originalName,
          size: mentor.resume.size,
          uploadedAt: mentor.resume.uploadedAt,
        }
      : null,
  };
}

export async function getPrincipalDashboard(_req, res, next) {
  try {
    const mentorRecords = await User.find({ role: 'mentor' })
      .select('profile createdAt +resume')
      .sort({ createdAt: -1 })
      .lean();
    const mentors = mentorRecords.map(publicMentor);
    return res.json({
      stats: {
        registered: mentors.length,
        pending: mentors.filter((mentor) => mentor.approvalStatus === 'pending').length,
        approved: mentors.filter((mentor) => mentor.approvalStatus === 'approved').length,
        rejected: mentors.filter((mentor) => mentor.approvalStatus === 'rejected').length,
      },
      mentors,
    });
  } catch (error) {
    return next(error);
  }
}

export async function reviewMentor(req, res, next) {
  try {
    const { mentorId } = req.params;
    const { decision } = req.body || {};
    if (!mongoose.isValidObjectId(mentorId)) {
      return res.status(400).json({ message: 'Choose a valid mentor profile.' });
    }
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ message: 'Choose approve or reject for this mentor profile.' });
    }

    const mentor = await User.findOne({ _id: mentorId, role: 'mentor' }).select('profile createdAt +resume');
    if (!mentor) return res.status(404).json({ message: 'Mentor profile not found.' });
    if (decision === 'approved' && !mentor.resume?.storageName) {
      return res.status(409).json({ message: 'A resume must be on file before this mentor can be approved.' });
    }

    mentor.profile = { ...(mentor.profile || {}), approvalStatus: decision };
    mentor.markModified('profile');
    await mentor.save();
    return res.json({ mentor: publicMentor(mentor) });
  } catch (error) {
    return next(error);
  }
}

export async function viewMentorResume(req, res, next) {
  try {
    const { mentorId } = req.params;
    if (!mongoose.isValidObjectId(mentorId)) {
      return res.status(400).json({ message: 'Choose a valid mentor profile.' });
    }

    const mentor = await User.findOne({ _id: mentorId, role: 'mentor' }).select('+resume');
    const storageName = mentor?.resume?.storageName;
    if (!isValidResumeStorageName(storageName)) {
      return res.status(404).json({ message: 'No resume is available for this mentor.' });
    }

    let resume;
    try {
      resume = await readFile(path.join(getResumeStorageDir(), storageName));
    } catch (error) {
      if (error.code === 'ENOENT') {
        return res.status(404).json({ message: 'The stored resume file is unavailable.' });
      }
      return next(error);
    }

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="mentor-resume.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.send(resume);
  } catch (error) {
    return next(error);
  }
}