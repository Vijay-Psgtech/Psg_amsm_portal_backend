import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import path from 'node:path';
import { sendMentorReviewEmail } from '../config/mailer.js';
import User from '../models/User.js';
import { getResumeStorageDir, isValidResumeStorageName } from '../utils/resumeStorage.js';
import { sendMentorDecisionEmail } from '../services/mail.js';
import { getProfileValidationMode } from '../services/profileValidationMode.js';
import { validateMentorApproval } from '../utils/profileValidation.js';

const MENTOR_PROFILE_FIELDS = [
  'name',
  'gender',
  'batch',
  'degree',
  'studyDepartment',
  'email',
  'mobile',
  'city',
  'linkedin',
  'role',
  'org',
  'orgAddress',
  'enterpriseName',
  'enterpriseAddress',
  'yearEstablished',
  'domain1',
  'domain2',
  'domain3',
  'entrepreneurBio',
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
  const approvalStatus = profile.approvalStatus === 'rejected' ? 'on_hold' : profile.approvalStatus || 'pending';
  const hodReview = profile.hodReview?.department === profile.studyDepartment
    && ['yes', 'no'].includes(profile.hodReview?.decision)
    ? {
        decision: profile.hodReview.decision,
        reviewedAt: profile.hodReview.reviewedAt,
      }
    : null;
  return {
    id: mentor._id.toString(),
    approvalStatus,
    reviewMessage: profile.approvalMessage || '',
    hodReview,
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
    const [mentorRecords, profileValidationMode] = await Promise.all([
      User.find({ role: 'mentor' })
        .select('name email profile createdAt +resume')
        .sort({ createdAt: -1 })
        .lean(),
      getProfileValidationMode(),
    ]);
    const mentors = mentorRecords.map(publicMentor);
    return res.json({
      stats: {
        registered: mentors.length,
        pending: mentors.filter((mentor) => mentor.approvalStatus === 'pending').length,
        approved: mentors.filter((mentor) => mentor.approvalStatus === 'approved').length,
        on_hold: mentors.filter((mentor) => mentor.approvalStatus === 'on_hold').length,
      },
      profileValidationMode,
      mentors,
    });
  } catch (error) {
    return next(error);
  }
}

export async function reviewMentor(req, res, next) {
  try {
    const { mentorId } = req.params;
    const { decision, message: rawMessage } = req.body || {};
    if (!mongoose.isValidObjectId(mentorId)) {
      return res.status(400).json({ message: 'Choose a valid mentor profile.' });
    }
    if (!['approved', 'on_hold'].includes(decision)) {
      return res.status(400).json({ message: 'Choose approve or put this mentor profile on hold.' });
    }

    const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    if (decision === 'on_hold' && (!message || message.length > 1000)) {
      return res.status(400).json({ message: 'Enter an on-hold message of 1–1,000 characters.' });
    }

    const mentor = await User.findOne({ _id: mentorId, role: 'mentor' }).select('name email profile createdAt +resume');
    if (!mentor) return res.status(404).json({ message: 'Mentor profile not found.' });
    if (!['yes', 'no'].includes(mentor.profile?.hodReview?.decision)) {
      return res.status(409).json({ message: 'The department HOD must review this mentor before the final decision.' });
    }
    if (decision === 'approved' && await getProfileValidationMode() === 'updated') {
      const validationError = validateMentorApproval(mentor.profile || {});
      if (validationError) return res.status(409).json({ message: validationError });
    }
    if (decision === 'approved' && !mentor.resume?.storageName) {
      return res.status(409).json({ message: 'A resume must be on file before this mentor can be approved.' });
    }
    if (
      mentor.profile?.studyDepartment
      && (
        mentor.profile.hodReview?.department !== mentor.profile.studyDepartment
        || !['yes', 'no'].includes(mentor.profile.hodReview?.decision)
      )
    ) {
      return res.status(409).json({ message: 'The mentor’s department HoD must submit a recommendation before final review.' });
    }

    const previousStatus = mentor.profile?.approvalStatus === 'rejected'
      ? 'on_hold'
      : mentor.profile?.approvalStatus || 'pending';
    const statusChanged = previousStatus !== decision;
    mentor.profile = {
      ...(mentor.profile || {}),
      approvalStatus: decision,
      approvalMessage: decision === 'on_hold' ? message : '',
    };
    mentor.markModified('profile');
    await mentor.save();

    let emailSent = null;
    if (statusChanged) {
      try {
        await sendMentorReviewEmail({
          to: mentor.email,
          name: mentor.name,
          status: decision,
          message,
        });
        emailSent = true;
      } catch (error) {
        console.error('Mentor review email delivery failed:', error.message);
        emailSent = false;
      }
    }

    return res.json({ mentor: publicMentor(mentor), emailSent });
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