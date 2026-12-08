import mongoose from 'mongoose';

const profileValidationModeSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'profile-validation-mode' },
    mode: { type: String, enum: ['legacy', 'updated'], default: 'updated', required: true },
  },
  { timestamps: true, versionKey: false }
);

export default mongoose.model('ProfileValidationMode', profileValidationModeSchema);
