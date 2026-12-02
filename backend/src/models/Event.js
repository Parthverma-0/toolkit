const mongoose = require('mongoose');

// Events shown on the startup dashboard; also counted in incubator activity reports
const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: String,
    type: {
      type: String,
      enum: [...new Set(['workshop', 'webinar', 'demo_day', 'hackathon', 'networking', 'bootcamp', 'pitch_event', 'other', ...require('../utils/crm').EVENT_CATEGORIES])],
      required: true,
    },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    incubator: { type: mongoose.Schema.Types.ObjectId, ref: 'Incubator' },
    cohort: { type: mongoose.Schema.Types.ObjectId, ref: 'Cohort' }, // cohort-only event
    bannerUrl: String,
    mode: { type: String, enum: ['online', 'offline', 'hybrid'], default: 'online' },
    venue: String,
    meetingLink: String,
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    capacity: { type: Number, min: 1 },
    price: { type: Number, min: 0, default: 0 }, // ticket price in whole rupees, 0 = free (platform keeps 10% of paid tickets)
    visibility: { type: String, enum: ['public', 'incubator_only', 'cohort_only'], default: 'public' },
    status: { type: String, enum: ['draft', 'published', 'completed', 'cancelled'], default: 'draft' },
    // A mentor's event goes live only after an admin approves it. Events made by admins and incubators are approved at once.
    approval: {
      status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: Date,
      reason: String,
    },

    // Incubator CRM: planning, outcomes and participants
    coordinator: String,
    scheme: { type: mongoose.Schema.Types.ObjectId, ref: 'Scheme' },
    startups: [{ type: mongoose.Schema.Types.ObjectId, ref: 'PortfolioRecord' }],
    speakers: [{ name: String, designation: String, organisation: String }],
    mentors: [String],
    budget: Number,
    expenditure: Number,
    photos: [String],
    attendanceSheetUrl: String,
    feedbackFormUrl: String,
    reportUrl: String,
    outcomes: String,
    participants: [{
      name: { type: String, required: true }, organisation: String, startup: { type: mongoose.Schema.Types.ObjectId, ref: 'PortfolioRecord' },
      email: String, phone: String, category: { type: String, enum: ['startup', 'mentor', 'speaker', 'student', 'guest', 'other'], default: 'startup' },
      registeredOn: { type: Date, default: Date.now }, attendance: { type: String, enum: ['registered', 'attended', 'absent'], default: 'registered' },
      feedback: String,
    }],
  },
  { timestamps: true }
);

eventSchema.index({ startsAt: 1, status: 1 });
eventSchema.index({ incubator: 1, startsAt: -1 });

module.exports = mongoose.model('Event', eventSchema);
