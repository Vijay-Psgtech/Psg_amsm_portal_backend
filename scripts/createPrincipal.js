import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../models/User.js';
import connectDB from '../config/db.js';
<<<<<<< HEAD
import { USER_ROLES } from '../utils/roles.js';
=======
>>>>>>> origin/main

dotenv.config();

const required = ['PRINCIPAL_NAME', 'PRINCIPAL_EMAIL', 'PRINCIPAL_STAFF_ID', 'PRINCIPAL_PASSWORD'];

function normalizeIdentifier(value) {
  const identifier = value.trim().toLowerCase();
  return identifier.includes('@') ? identifier : identifier.replace(/[\s().-]/g, '');
}

async function createPrincipal() {
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Set ${missing.join(', ')} in the backend environment before provisioning a principal.`);
  }

  const email = process.env.PRINCIPAL_EMAIL.trim().toLowerCase();
  const password = process.env.PRINCIPAL_PASSWORD;
  if (Buffer.byteLength(password, 'utf8') < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('PRINCIPAL_PASSWORD must be between 12 and 72 bytes.');
  }

  await connectDB();
  await User.create({
<<<<<<< HEAD
    role: USER_ROLES.PRINCIPAL,
=======
    role: 'principal',
>>>>>>> origin/main
    name: process.env.PRINCIPAL_NAME.trim(),
    email,
    loginIdentifiers: [
      normalizeIdentifier(email),
      normalizeIdentifier(process.env.PRINCIPAL_STAFF_ID),
    ],
    passwordHash: await bcrypt.hash(password, 12),
    profile: {
      name: process.env.PRINCIPAL_NAME.trim(),
      email,
      staffId: process.env.PRINCIPAL_STAFF_ID.trim(),
    },
  });
  console.log(`Principal account created for ${email}. Remove PRINCIPAL_PASSWORD from the environment.`);
}

try {
  await createPrincipal();
} catch (error) {
  console.error('Unable to create principal account:', error.message);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState) await mongoose.disconnect();
<<<<<<< HEAD
}
=======
}
>>>>>>> origin/main
