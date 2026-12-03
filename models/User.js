import mongoose from 'mongoose';
<<<<<<< HEAD
import { STORED_USER_ROLES } from '../utils/roles.js';
=======
>>>>>>> origin/main

const resumeSchema = new mongoose.Schema(
  {
    storageName: { type: String, required: true },
    originalName: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedAt: { type: Date, required: true },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    role: {
      type: String,
<<<<<<< HEAD
      enum: STORED_USER_ROLES,
=======
      enum: ['mentor', 'mentee', 'coordinator', 'principal'],
>>>>>>> origin/main
      required: true,
    },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    loginIdentifiers: { type: [String], required: true },
    passwordHash: { type: String, required: true, select: false },
    profile: { type: mongoose.Schema.Types.Mixed, required: true },
    resume: { type: resumeSchema, select: false },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, loginIdentifiers: 1 }, { unique: true });

<<<<<<< HEAD
export default mongoose.model('User', userSchema);
=======
export default mongoose.model('User', userSchema);
>>>>>>> origin/main
