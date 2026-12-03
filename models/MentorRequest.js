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
    assessment: {
      rating: { type: Number, min: 1, max: 5, default: null },
      notes: { type: String, trim: true, maxlength: 2000, default: '' },
      updatedAt: { type: Date, default: null },
    },
    assessmentHistory: [{
      rating: { type: Number, min: 1, max: 5, required: true },
      notes: { type: String, trim: true, maxlength: 2000, default: '' },
      updatedAt: { type: Date, required: true },
    }],
    sessions: [{
      number: { type: Number, min: 1, max: 4, required: true },
      scheduledAt: { type: Date, default: null },
      timezone: { type: String, trim: true, maxlength: 80, default: '' },
      meetingUrl: { type: String, trim: true, maxlength: 2048, default: '' },
      scheduleHistory: [{
        scheduledAt: { type: Date, required: true },
        timezone: { type: String, trim: true, maxlength: 80, default: '' },
        meetingUrl: { type: String, trim: true, maxlength: 2048, default: '' },
        changedAt: { type: Date, required: true },
      }],
      cancelledAt: { type: Date, default: null },
      cancellationNote: { type: String, trim: true, maxlength: 500, default: '' },
      heldAt: { type: Date, default: null },
      attendance: { type: String, enum: ['attended', 'absent'], default: null },
      feedback: { type: String, trim: true, maxlength: 2000, default: '' },
    }],
  },
  { timestamps: true }
);

mentorRequestSchema.index({ mentee: 1, createdAt: -1 });
mentorRequestSchema.index({ mentor: 1, status: 1, createdAt: -1 });
mentorRequestSchema.index(
  { mentee: 1, mentor: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' }, name: 'one_pending_request_per_pair' }
);
mentorRequestSchema.index(
  { mentee: 1, mentor: 1 },
  { unique: true, partialFilterExpression: { status: 'accepted' }, name: 'one_accepted_request_per_pair' }
);

export default mongoose.model('MentorRequest', mentorRequestSchema);
