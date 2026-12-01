const mongoose = require('mongoose');

// "Mentoring" section of the startup dashboard: 1:1 sessions with a mentor
const mentoringSessionSchema = new mongoose.Schema(
  {
    mentor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startup: { type: mongoose.Schema.Types.ObjectId, ref: 'Startup', required: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    topic: { type: String, required: true, trim: true },
    agenda: String,
    scheduledAt: { type: Date, required: true },
    durationMinutes: { type: Number, default: 30, min: 15 },
    mode: { type: String, enum: ['online', 'offline'], default: 'online' },
    meetingLink: String,
    location: String,
    status: {
      type: String,
      enum: ['requested', 'proposed', 'confirmed', 'completed', 'cancelled', 'rejected'],
      default: 'requested',
    },
    cancellation: {
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reason: String,
      at: Date,
    },
    // Snapshot of the offering booked, so later price edits never change an existing session
    offering: { type: mongoose.Schema.Types.ObjectId },
    price: { type: Number, default: 0, min: 0 },
    paymentStatus: { type: String, enum: ['none', 'pending', 'paid', 'refund_due', 'refunded'], default: 'none' },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    // Mentor counter-proposal of another time (status proposed); the startup accepts or declines
    proposal: { note: String, previousScheduledAt: Date, at: Date },
    mentorNotes: String,
    feedback: {
      rating: { type: Number, min: 1, max: 5 },
      comment: String,
    },
  },
  { timestamps: true }
);

mentoringSessionSchema.index({ mentor: 1, scheduledAt: 1 });
mentoringSessionSchema.index({ startup: 1, mentor: 1 }, { unique: true, partialFilterExpression: { status: 'requested' } });
mentoringSessionSchema.index({ startup: 1, status: 1 });

module.exports = mongoose.model('MentoringSession', mentoringSessionSchema);
