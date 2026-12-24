import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../models/User.js';
import connectDB from '../config/db.js';

dotenv.config();

async function createAdmin() {
  const required = ['ADMIN_NAME', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Set ${missing.join(', ')} before provisioning an admin account.`);

  const name = process.env.ADMIN_NAME.trim();
  const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('ADMIN_EMAIL must be a valid email address.');
  if (Buffer.byteLength(password, 'utf8') < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('ADMIN_PASSWORD must be between 12 and 72 bytes.');
  }

  await connectDB();
  await User.create({
    role: 'admin',
    name,
    email,
    loginIdentifiers: [email],
    passwordHash: await bcrypt.hash(password, 12),
    profile: { name, email },
  });
  console.log(`Admin account created for ${email}. Remove ADMIN_PASSWORD from the environment.`);
}

try {
  await createAdmin();
} catch (error) {
  console.error('Unable to provision admin account:', error.message);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
