const mongoose = require('mongoose');

// A startup's access to one video or one whole series, with the 80/20 split recorded at the
// time of sale (so a later change of the fee never rewrites history). Amounts in whole rupees
// except platformFee/mentorEarning, which are in paise-accurate rupees (2 decimals).
const purchaseSchema = new mongoose.Schema(
  {
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startup: { type: mongoose.Schema.Types.ObjectId, ref: 'Startup' },
    kind: { type: String, enum: ['video', 'series', 'event', 'session'], required: true },
    video: { type: mongoose.Schema.Types.ObjectId, ref: 'Video' },
    series: { type: mongoose.Schema.Types.ObjectId, ref: 'VideoSeries' },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' }, // kind event: `mentor` is the event organiser
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'MentoringSession' }, // kind session
    mentor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: String, // snapshot, so earnings still read well if the video is later deleted
    amount: { type: Number, required: true },
    feePercent: { type: Number, required: true },
    platformFee: { type: Number, required: true },
    mentorEarning: { type: Number, required: true },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', required: true, unique: true },
  },
  { timestamps: true }
);

purchaseSchema.index({ buyer: 1, video: 1 });
purchaseSchema.index({ buyer: 1, series: 1 });
purchaseSchema.index({ mentor: 1, createdAt: -1 });

module.exports = mongoose.model('Purchase', purchaseSchema);
