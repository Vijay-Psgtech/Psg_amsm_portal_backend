import mongoose from 'mongoose';

const websiteContentSchema = new mongoose.Schema(
  {
    section: {
      type: String,
      enum: ['banner', 'about', 'program', 'announcement', 'pillars', 'frameworks', 'journey', 'other'],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    body: { type: String, trim: true, maxlength: 5000, default: '' },
    imageUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    linkUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    active: { type: Boolean, default: true, required: true },
    order: { type: Number, min: 0, max: 10000, default: 0 },
  },
  { timestamps: true }
);

websiteContentSchema.index({ section: 1, active: 1, order: 1, createdAt: -1 });

export default mongoose.model('WebsiteContent', websiteContentSchema);
