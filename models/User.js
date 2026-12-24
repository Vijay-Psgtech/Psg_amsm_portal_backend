import mongoose from 'mongoose';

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
      enum: ['mentor', 'mentee', 'coordinator', 'hod', 'tutor', 'faculty_coordinator', 'program_coordinator', 'principal', 'admin'],
      required: true,
    },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    loginIdentifiers: { type: [String], required: true },
    passwordHash: { type: String, required: true, select: false },
    passwordResetOtpHash: { type: String, select: false },
    passwordResetOtpExpiresAt: { type: Date },
    passwordResetOtpAttempts: { type: Number, default: 0, select: false },
    passwordResetResendAvailableAt: { type: Date },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetTokenExpiresAt: { type: Date },
    profile: { type: mongoose.Schema.Types.Mixed, required: true },
    resume: { type: resumeSchema, select: false },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, loginIdentifiers: 1 }, { unique: true });

export default mongoose.model('User', userSchema);