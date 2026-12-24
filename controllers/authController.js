import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import jwt from 'jsonwebtoken';
import path from 'node:path';
import User from '../models/User.js';
import { canonicalRole } from '../utils/roles.js';
import { isDepartmentAvailable } from '../utils/departmentAvailability.js';
import { isBatchAvailable } from '../utils/batchAvailability.js';
import { getResumeStorageDir, isValidResumeStorageName } from '../utils/resumeStorage.js';
import { getProfileValidationMode } from '../services/profileValidationMode.js';
import { validateProfile } from '../utils/profileValidation.js';
import { normalizeMenteePaths } from '../utils/menteePaths.js';

const normalizeIdentifier = (value) => {
  const identifier = String(value).trim().toLowerCase();
  return identifier.includes('@') ? identifier : identifier.replace(/[\s().-]/g, '');
};

const SESSION_COOKIE_PATH = '/api';
const LEGACY_SESSION_COOKIE_PATH = '/api/auth';
const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
});
const clearSessionCookie = (res, path) =>
  res.clearCookie('mentorshipSession', { ...sessionCookieOptions(), path });

const PROFILE_FIELDS = {
  mentor: [
    'name', 'gender', 'batch', 'degree', 'studyDepartment', 'email', 'mobile', 'city', 'linkedin', 'role', 'org', 'industry',
    'orgAddress', 'enterpriseName', 'enterpriseAddress', 'yearEstablished', 'domain1', 'domain2', 'domain3',
    'entrepreneurBio', 'experience', 'expertise', 'bio', 'tracks', 'pods', 'format', 'slots', 'timezone', 'problem',
    'consent',
  ],
  mentee: [
    'name', 'gender', 'roll', 'dept', 'year', 'email', 'mobile', 'tutor', 'path', 'paths', 'industries', 'help',
    'skills', 'project', 'format', 'frequency', 'consent',
  ],
  coordinator: ['name', 'gender', 'staffId', 'designation', 'dept', 'email', 'mobile', 'programRole', 'batch', 'consent'],
};

const REQUIRED_FIELDS = {
  mentor: ['name', 'studyDepartment', 'email'],
  mentee: ['name', 'roll', 'dept', 'year', 'email', 'path', 'help'],
  coordinator: ['name', 'staffId', 'designation', 'dept', 'email', 'programRole'],
};
const LEGACY_REQUIRED_FIELDS = {
  mentor: ['name', 'batch', 'studyDepartment', 'email', 'city', 'role', 'org', 'industry', 'experience', 'bio', 'tracks'],
  mentee: REQUIRED_FIELDS.mentee,
  coordinator: REQUIRED_FIELDS.coordinator,
};
const COORDINATOR_ACCOUNT_ROLES = {
  'Program coordinator': 'program_coordinator',
  'Faculty coordinator': 'faculty_coordinator',
  'Department tutor': 'tutor',
  'Head of Department (HOD)': 'hod',
};
const hasRole = (role) => Object.hasOwn(PROFILE_FIELDS, role);
const toPublicUser = (user) => ({
  id: user.id,
  role: canonicalRole(user.role),
  name: user.name,
  email: user.email,
  profile: user.profile,
  resume: user.resume
    ? {
        originalName: user.resume.originalName,
        size: user.resume.size,
        uploadedAt: user.resume.uploadedAt,
      }
    : null,
});

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

async function storeResume(file) {
  const storageName = `${randomUUID()}.pdf`;
  const storageDirectory = getResumeStorageDir();
  const storagePath = path.join(storageDirectory, storageName);
  const originalName = file.originalname
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, 160) || 'resume.pdf';

  await mkdir(storageDirectory, { recursive: true });
  await writeFile(storagePath, file.buffer, { flag: 'wx', mode: 0o600 });
  return {
    storagePath,
    resume: {
      storageName,
      originalName,
      size: file.size,
      uploadedAt: new Date(),
    },
  };
}

async function removeStoredFile(storagePath) {
  try {
    await unlink(storagePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export async function register(req, res, next) {
  let storedResumePath;
  try {
    const body = req.body || {};
    const { password } = body;
    const role = canonicalRole(body.role);
    let submittedProfile = body.profile;
    if (typeof submittedProfile === 'string') {
      try {
        submittedProfile = JSON.parse(submittedProfile);
      } catch {
        return res.status(400).json({ message: 'Profile details must be valid JSON.' });
      }
    }

    if (!hasRole(role)) {
      return res.status(400).json({ message: 'Choose a valid profile type.' });
    }
    const validationMode = await getProfileValidationMode();
    if (role === 'mentor' && !req.file) {
      return res.status(400).json({ message: 'Upload your resume as a PDF before submitting your mentor profile.' });
    }
    if (role !== 'mentor' && req.file) {
      return res.status(400).json({ message: 'Resume uploads are only accepted for mentor profiles.' });
    }
    if (req.file && req.file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return res.status(400).json({ message: 'The uploaded file is not a valid PDF document.' });
    }
    if (!submittedProfile || typeof submittedProfile !== 'object' || Array.isArray(submittedProfile)) {
      return res.status(400).json({ message: 'Profile details are required.' });
    }
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ message: 'Password must be at least 8 characters and no more than 72 bytes.' });
    }

    const profile = Object.fromEntries(
      Object.entries(submittedProfile)
        .filter(([key]) => PROFILE_FIELDS[role].includes(key))
        .map(([key, value]) => [
          key,
          typeof value === 'string' ? value.trim() : Array.isArray(value) ? value.map((item) => String(item).trim()) : value,
        ])
    );
    if (role === 'mentee' && !normalizeMenteePaths(profile, validationMode === 'updated' ? 2 : 1)) {
      return res.status(400).json({
        message: validationMode === 'updated'
          ? 'Choose up to two valid mentoring paths.'
          : 'Choose one valid mentoring path.',
      });
    }
    const requiredFields = (validationMode === 'legacy' ? LEGACY_REQUIRED_FIELDS : REQUIRED_FIELDS)[role];
    const missing = requiredFields.filter((field) => {
      const value = profile[field];
      return Array.isArray(value) ? value.length === 0 : typeof value !== 'string' || value.length === 0;
    });

    if (missing.length > 0) {
      return res.status(400).json({ message: `Complete the required profile fields: ${missing.join(', ')}.` });
    }
    const profileValidationError = validateProfile(role, profile, validationMode);
    if (profileValidationError) {
      return res.status(400).json({ message: profileValidationError });
    }
    if (!isValidEmail(profile.email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (role === 'mentor' && !await isDepartmentAvailable(profile.studyDepartment)) {
      return res.status(400).json({ message: 'Choose the department where you studied at PSG Tech.' });
    }
    if (role === 'mentor' && profile.batch && !await isBatchAvailable(profile.batch)) {
      return res.status(400).json({ message: 'Choose an active PSG Tech batch.' });
    }
    // if (profile.consent !== true) {
    //   return res.status(400).json({ message: 'Please confirm the profile consent before saving.' });
    // }
    if (role === 'coordinator' && !await isDepartmentAvailable(profile.dept)) {
      return res.status(400).json({ message: 'Choose a valid department for your coordinator profile.' });
    }
    if (role === 'coordinator' && !Object.hasOwn(COORDINATOR_ACCOUNT_ROLES, profile.programRole)) {
      return res.status(400).json({ message: 'Choose a valid program-team role.' });
    }

    profile.email = profile.email.toLowerCase();
    if (role === 'coordinator') profile.assignedDepartment = profile.dept;
    let resume;
    if (role === 'mentor') {
      profile.approvalStatus = 'pending';
      profile.hodReview = null;
      const savedResume = await storeResume(req.file);
      storedResumePath = savedResume.storagePath;
      resume = savedResume.resume;
    }

    const loginIdentifiers = [normalizeIdentifier(profile.email)];
    if (role === 'mentor' && profile.mobile) loginIdentifiers.push(normalizeIdentifier(profile.mobile));
    if (role === 'mentee') loginIdentifiers.push(normalizeIdentifier(profile.roll));
    if (role === 'coordinator') loginIdentifiers.push(normalizeIdentifier(profile.staffId));

    const user = await User.create({
      role: role === 'coordinator' ? COORDINATOR_ACCOUNT_ROLES[profile.programRole] : role,
      name: profile.name,
      email: profile.email,
      loginIdentifiers,
      passwordHash: await bcrypt.hash(password, 12),
      profile,
      ...(resume ? { resume } : {}),
    });

    return res.status(201).json({
      message: role === 'mentor'
        ? 'Profile and resume submitted. Your department HOD and the principal must review your profile before you can sign in.'
        : 'Profile saved. You can now sign in.',
      user: { id: user.id, role: user.role, name: user.name, email: user.email },
    });
  } catch (error) {
    if (storedResumePath) {
      try {
        await removeStoredFile(storedResumePath);
      } catch (cleanupError) {
        console.error('Unable to remove an unclaimed mentor resume:', cleanupError);
      }
    }
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account already exists with that email or sign-in ID.' });
    }
    return next(error);
  }
}

export async function submitMentorResume(req, res, next) {
  let storedResumePath;
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !req.file) {
      return res.status(400).json({ message: 'Enter your mentor email and password, then choose a PDF resume.' });
    }
    if (req.file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return res.status(400).json({ message: 'The uploaded file is not a valid PDF document.' });
    }

    const mentor = await User.findOne({
      role: 'mentor',
      loginIdentifiers: normalizeIdentifier(email),
    }).select('+passwordHash +resume');
    const passwordMatches = mentor ? await bcrypt.compare(password, mentor.passwordHash) : false;
    if (!passwordMatches) {
      return res.status(401).json({ message: 'The mentor email or password is incorrect.' });
    }

    const previousStorageName = mentor.resume?.storageName;
    const savedResume = await storeResume(req.file);
    storedResumePath = savedResume.storagePath;
    mentor.resume = savedResume.resume;
    mentor.profile = { ...(mentor.profile || {}), approvalStatus: 'pending', hodReview: null };
    mentor.markModified('profile');
    await mentor.save();

    clearSessionCookie(res, SESSION_COOKIE_PATH);
    clearSessionCookie(res, LEGACY_SESSION_COOKIE_PATH);
    if (isValidResumeStorageName(previousStorageName)) {
      try {
        await removeStoredFile(path.join(getResumeStorageDir(), previousStorageName));
      } catch (cleanupError) {
        console.error('Unable to remove the replaced mentor resume:', cleanupError);
      }
    }

    return res.json({
      message: 'Resume submitted. Your department HOD and the principal must review your mentor profile before you can sign in.',
    });
  } catch (error) {
    if (storedResumePath) {
      try {
        await removeStoredFile(storedResumePath);
      } catch (cleanupError) {
        console.error('Unable to remove an unclaimed mentor resume:', cleanupError);
      }
    }
    return next(error);
  }
}

export async function updateProfile(req, res, next) {
  let storedResumePath;
  try {
    const role = canonicalRole(req.auth.role);
    if (!['mentor', 'mentee', 'coordinator'].includes(role)) {
      return res.status(403).json({ message: 'This account type cannot edit a profile here.' });
    }
    const validationMode = await getProfileValidationMode();

    let submittedProfile = req.body?.profile;
    if (typeof submittedProfile === 'string') {
      try {
        submittedProfile = JSON.parse(submittedProfile);
      } catch {
        return res.status(400).json({ message: 'Profile details must be valid JSON.' });
      }
    }
    if (!submittedProfile || typeof submittedProfile !== 'object' || Array.isArray(submittedProfile)) {
      return res.status(400).json({ message: 'Profile details are required.' });
    }
    if (role !== 'mentor' && req.file) {
      return res.status(400).json({ message: 'Resume uploads are only accepted for mentor profiles.' });
    }
    if (req.file && req.file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return res.status(400).json({ message: 'The uploaded file is not a valid PDF document.' });
    }

    const profile = Object.fromEntries(
      Object.entries(submittedProfile)
        .filter(([key]) => PROFILE_FIELDS[role].includes(key))
        .map(([key, value]) => [
          key,
          typeof value === 'string'
            ? value.trim()
            : Array.isArray(value)
              ? value.map((item) => String(item).trim())
              : value,
        ])
    );
    if (role === 'mentee' && !normalizeMenteePaths(profile, validationMode === 'updated' ? 2 : 1)) {
      return res.status(400).json({
        message: validationMode === 'updated'
          ? 'Choose up to two valid mentoring paths.'
          : 'Choose one valid mentoring path.',
      });
    }
    const requiredFields = (validationMode === 'legacy' ? LEGACY_REQUIRED_FIELDS : REQUIRED_FIELDS)[role];
    const missing = requiredFields.filter((field) => {
      const value = profile[field];
      return Array.isArray(value) ? value.length === 0 : typeof value !== 'string' || value.length === 0;
    });
    if (missing.length > 0) {
      return res.status(400).json({ message: `Complete the required profile fields: ${missing.join(', ')}.` });
    }
    const profileValidationError = validateProfile(role, profile, validationMode);
    if (profileValidationError) {
      return res.status(400).json({ message: profileValidationError });
    }
    if (!isValidEmail(profile.email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (role === 'mentor' && !await isDepartmentAvailable(profile.studyDepartment)) {
      return res.status(400).json({ message: 'Choose the department where you studied at PSG Tech.' });
    }
    if (role === 'mentor' && profile.batch && !await isBatchAvailable(profile.batch)) {
      return res.status(400).json({ message: 'Choose an active PSG Tech batch.' });
    }
    if (role === 'mentee' && !profile.email.toLowerCase().endsWith('@psgtech.ac.in')) {
      return res.status(400).json({ message: 'Enter your @psgtech.ac.in college email address.' });
    }
    if (role === 'coordinator' && !await isDepartmentAvailable(profile.dept)) {
      return res.status(400).json({ message: 'Choose a valid department.' });
    }
    if (role === 'coordinator' && !Object.hasOwn(COORDINATOR_ACCOUNT_ROLES, profile.programRole)) {
      return res.status(400).json({ message: 'Choose a valid program-team role.' });
    }
    profile.email = profile.email.toLowerCase();
    const user = await User.findById(req.auth.userId).select('+resume');
    if (!user || canonicalRole(user.role) !== role) {
      return res.status(404).json({ message: 'Profile not found.' });
    }
    if (
      role === 'coordinator'
      && user.profile?.programRole
      && profile.programRole !== user.profile.programRole
    ) {
      return res.status(400).json({ message: 'Your program-team role cannot be changed after profile creation.' });
    }

    let replacementResume;
    if (req.file) {
      replacementResume = await storeResume(req.file);
      storedResumePath = replacementResume.storagePath;
    }

    const previousStorageName = user.resume?.storageName;
    user.name = profile.name;
    user.email = profile.email;
    user.loginIdentifiers = [
      normalizeIdentifier(profile.email),
      ...(role === 'mentor' && profile.mobile ? [normalizeIdentifier(profile.mobile)] : []),
      ...(role === 'mentee' ? [normalizeIdentifier(profile.roll)] : []),
      ...(role === 'coordinator' ? [normalizeIdentifier(profile.staffId)] : []),
    ];
    user.profile = {
      ...(user.profile || {}),
      ...profile,
      ...(role === 'coordinator' ? { assignedDepartment: profile.dept } : {}),
    };
    if (role === 'coordinator') user.role = COORDINATOR_ACCOUNT_ROLES[profile.programRole];
    if (replacementResume) user.resume = replacementResume.resume;
    user.markModified('profile');
    await user.save();
    storedResumePath = undefined;

    if (replacementResume && isValidResumeStorageName(previousStorageName)) {
      try {
        await removeStoredFile(path.join(getResumeStorageDir(), previousStorageName));
      } catch (cleanupError) {
        console.error('Unable to remove the replaced mentor resume:', cleanupError);
      }
    }

    return res.json({ user: toPublicUser(user) });
  } catch (error) {
    if (storedResumePath) {
      try {
        await removeStoredFile(storedResumePath);
      } catch (cleanupError) {
        console.error('Unable to remove an unclaimed mentor resume:', cleanupError);
      }
    }
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account already exists with that email or sign-in ID.' });
    }
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const body = req.body || {};
    const { identifier, password, remember } = body;
    const role = canonicalRole(body.role);
    if ((!hasRole(role) && !['principal', 'admin'].includes(role)) || typeof identifier !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Enter your sign-in details and choose your profile type.' });
    }

    const user = await User.findOne({
      role: role === 'mentee'
        ? { $in: ['mentee', 'student'] }
        : role === 'coordinator'
          ? { $in: ['coordinator', 'hod', 'tutor', 'faculty_coordinator', 'program_coordinator'] }
          : role,
      loginIdentifiers: normalizeIdentifier(identifier),
    }).select('+passwordHash +resume');
    const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!passwordMatches) {
      return res.status(401).json({ message: 'The profile type, sign-in ID or password is incorrect.' });
    }
    if (user.role === 'mentor' && user.profile?.approvalStatus !== 'approved') {
      const message = ['on_hold', 'rejected'].includes(user.profile?.approvalStatus)
        ? `Your mentor profile is on hold.${user.profile?.approvalMessage ? ` ${user.profile.approvalMessage}` : ''}`
        : 'Your mentor profile is awaiting principal approval. You can sign in after it is approved.';
      return res.status(403).json({ message });
    }
    if (canonicalRole(user.role) === 'coordinator'
      && (
        typeof (user.profile?.assignedDepartment || user.profile?.dept) !== 'string'
        || !(user.profile?.assignedDepartment || user.profile?.dept).trim()
      )) {
      return res.status(403).json({
        message: 'Your coordinator profile must have a valid department before you can access the dashboard.',
      });
    }

    const persistent = remember === true;
    const token = jwt.sign(
      { sub: user.id, role: canonicalRole(user.role) },
      process.env.JWT_SECRET,
      { expiresIn: persistent ? '30d' : '1d' }
    );
    clearSessionCookie(res, LEGACY_SESSION_COOKIE_PATH);
    const cookieOptions = { ...sessionCookieOptions(), path: SESSION_COOKIE_PATH };
    if (persistent) cookieOptions.maxAge = 30 * 24 * 60 * 60 * 1000;
    res.cookie('mentorshipSession', token, cookieOptions);

    return res.json({
      user: toPublicUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

export async function currentUser(req, res, next) {
  try {
    const user = await User.findById(req.auth.userId).select('+resume');
    if (!user || canonicalRole(user.role) !== req.auth.role) {
      clearSessionCookie(res, SESSION_COOKIE_PATH);
      clearSessionCookie(res, LEGACY_SESSION_COOKIE_PATH);
      return res.status(401).json({ message: 'Your sign-in session has expired. Please sign in again.' });
    }
    if (user.role === 'mentor' && user.profile?.approvalStatus !== 'approved') {
      clearSessionCookie(res, SESSION_COOKIE_PATH);
      clearSessionCookie(res, LEGACY_SESSION_COOKIE_PATH);
      return res.status(401).json({ message: 'Your mentor profile is awaiting department HOD and principal review.' });
    }
    if (canonicalRole(user.role) === 'coordinator'
      && (
        typeof (user.profile?.assignedDepartment || user.profile?.dept) !== 'string'
        || !(user.profile?.assignedDepartment || user.profile?.dept).trim()
      )) {
      clearSessionCookie(res, SESSION_COOKIE_PATH);
      clearSessionCookie(res, LEGACY_SESSION_COOKIE_PATH);
      return res.status(401).json({
        message: 'Your coordinator profile must have a valid department. Please update your profile before signing in.',
      });
    }

    return res.json({
      user: toPublicUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

export function logout(_req, res) {
  clearSessionCookie(res, SESSION_COOKIE_PATH);
  clearSessionCookie(res, LEGACY_SESSION_COOKIE_PATH);
  return res.json({ message: 'Signed out.' });
}