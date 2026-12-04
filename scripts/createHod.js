import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../models/User.js';
import connectDB from '../config/db.js';
import { DEPARTMENTS } from '../utils/departments.js';

dotenv.config();

const REQUIRED = ['HOD_NAME', 'HOD_EMAIL', 'HOD_STAFF_ID', 'HOD_PASSWORD', 'HOD_DEPARTMENT'];

function normalizeIdentifier(value) {
  const identifier = value.trim().toLowerCase();
  return identifier.includes('@') ? identifier : identifier.replace(/[\s().-]/g, '');
}

async function createHod() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo HOD provisioning is disabled in production.');
  }
  const missing = REQUIRED.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Set ${missing.join(', ')} in the backend environment before provisioning the HOD.`);
  }

  const name = process.env.HOD_NAME.trim();
  const email = process.env.HOD_EMAIL.trim().toLowerCase();
  const staffId = process.env.HOD_STAFF_ID.trim();
  const department = process.env.HOD_DEPARTMENT.trim();
  const password = process.env.HOD_PASSWORD;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('HOD_EMAIL must be a valid email address.');
  }
  if (!DEPARTMENTS.includes(department)) {
    throw new Error(`HOD_DEPARTMENT must be one of: ${DEPARTMENTS.join(', ')}.`);
  }
  if (Buffer.byteLength(password, 'utf8') < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('HOD_PASSWORD must be between 12 and 72 bytes.');
  }

  await connectDB();
  const user = await User.findOne({ email });
  if (user && user.role !== 'coordinator') {
    throw new Error('HOD_EMAIL is already used by a non-coordinator account.');
  }

  const profile = {
    ...(user?.profile || {}),
    name,
    staffId,
    designation: 'Professor',
    dept: department,
    assignedDepartment: department,
    email,
    programRole: 'Head of Department (HOD)',
    consent: true,
  };
  const loginIdentifiers = [...new Set([normalizeIdentifier(email), normalizeIdentifier(staffId)])];
  const passwordHash = await bcrypt.hash(password, 12);

  if (user) {
    user.name = name;
    user.loginIdentifiers = loginIdentifiers;
    user.passwordHash = passwordHash;
    user.profile = profile;
    user.markModified('profile');
    await user.save();
    console.log(`HOD demo account updated for ${email} (${department}).`);
    return;
  }

  await User.create({
    role: 'coordinator',
    name,
    email,
    loginIdentifiers,
    passwordHash,
    profile,
  });
  console.log(`HOD demo account created for ${email} (${department}). Sign in as Program coordinator.`);
}

try {
  await createHod();
} catch (error) {
  console.error('Unable to provision HOD demo account:', error.message);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
