import mongoose from 'mongoose';

const industryProblemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    dept: { type: String, required: true, trim: true, maxlength: 80 },
    level: { type: String, required: true, trim: true, maxlength: 40 },
    source: { type: String, required: true, trim: true, maxlength: 80 },
    status: { type: String, enum: ['pending', 'open', 'closed', 'archived'], default: 'pending', required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

industryProblemSchema.index({ status: 1, dept: 1 });

export default mongoose.model('IndustryProblem', industryProblemSchema);
