const mongoose = require('mongoose');
const { SECTORS, VIDEO_CATEGORIES } = require('../utils/constants');

const mentorProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    photo: String,
    designation: { type: String, trim: true },
    organization: { type: String, trim: true },
    bio: { type: String, maxlength: 2000 },
    yearsOfExperience: { type: Number, min: 0 },
    expertise: [{ type: String, enum: VIDEO_CATEGORIES }],
    sectors: [{ type: String, enum: SECTORS }],
    // What a mentor sells: "<topic> for <duration> costs <price>". Price 0 = free. Startups book one of these.
    offerings: [
      {
        topic: { type: String, required: true, trim: true, maxlength: 120 },
        description: { type: String, trim: true, maxlength: 500 },
        durationMinutes: { type: Number, required: true, min: 15, max: 180 },
        price: { type: Number, required: true, min: 0, max: 50000 },
        active: { type: Boolean, default: true },
      },
    ],
    linkedin: String,
    website: String,
    // Weekly slots a startup can book a mentoring session in
    availability: [
      {
        day: { type: String, enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] },
        from: String, // "10:00"
        to: String, // "12:00"
      },
    ],
    // Where the admin sends earnings (video sales minus the platform fee)
    payoutDetails: {
      accountHolder: { type: String, trim: true, maxlength: 100 },
      upiId: { type: String, trim: true, maxlength: 100 },
      bankName: { type: String, trim: true, maxlength: 100 },
      accountNumber: { type: String, trim: true, maxlength: 30 },
      ifsc: { type: String, trim: true, uppercase: true, maxlength: 15 },
    },
    isVerified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MentorProfile', mentorProfileSchema);
