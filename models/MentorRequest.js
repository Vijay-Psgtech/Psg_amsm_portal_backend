import mongoose from 'mongoose';

const mentorRequestSchema = new mongoose.Schema(
  {
    mentee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    mentor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    problem: { type: mongoose.Schema.Types.ObjectId, ref: 'IndustryProblem', default: null },
    path: { type: String, enum: ['STAR', 'IDEA', 'GRAD'], required: true },
    mentorSuggestion: { type: Boolean, default: false },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'withdrawn'],
      default: 'pending',
      required: true,
    },
    progressStep: { type: Number, min: 1, max: 4, default: null },
    sessions: [{
      number: { type: Number, min: 1, max: 4, required: true },
      heldAt: { type: Date, required: true },
      feedback: { type: String, trim: true, maxlength: 2000, default: '' },
    }],
    activeMentee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      unique: true,
      sparse: true,
    },
  },
  { timestamps: true }
);

mentorRequestSchema.index({ mentee: 1, createdAt: -1 });
mentorRequestSchema.index({ mentor: 1, status: 1, createdAt: -1 });

export default mongoose.model('MentorRequest', mentorRequestSchema);
