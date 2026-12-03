import mongoose from 'mongoose';

const mentorMessageSchema = new mongoose.Schema(
  {
    request: { type: mongoose.Schema.Types.ObjectId, ref: 'MentorRequest', required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, trim: true, required: true, maxlength: 2000 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

mentorMessageSchema.index({ request: 1, createdAt: 1 });
mentorMessageSchema.index({ recipient: 1, readAt: 1 });

export default mongoose.model('MentorMessage', mentorMessageSchema);
