const mongoose = require('mongoose');

const TICKET_CATEGORIES = ['account', 'profile', 'tools', 'incubation', 'funding', 'technical', 'other'];
const TICKET_STATUSES = ['open', 'in_progress', 'resolved'];
const VIDEO_AUDIENCES = ['all', 'startup', 'incubator', 'mentor', 'investor'];

// A question sent to the Startup Toolkit team from the support page or the help chat.
// Works without a login (name and email are then required), so people locked out can still write.
const supportTicketSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    role: String,
    category: { type: String, enum: TICKET_CATEGORIES, default: 'other' },
    subject: { type: String, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    source: { type: String, enum: ['support_page', 'chat'], default: 'support_page' },
    page: { type: String, maxlength: 300 },
    status: { type: String, enum: TICKET_STATUSES, default: 'open' },
    adminNote: { type: String, maxlength: 2000 },
    // Answers emailed to the person from the admin panel
    replies: [{ body: { type: String, maxlength: 4000 }, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now }, emailed: Boolean }],
    resolvedAt: Date,
  },
  { timestamps: true }
);
supportTicketSchema.index({ status: 1, createdAt: -1 });
supportTicketSchema.index({ user: 1, createdAt: -1 });

// A how-to video (YouTube / Vimeo link) shown on the support page. Managed by admins.
const supportVideoSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 1000 },
    url: { type: String, required: true },
    audience: { type: String, enum: VIDEO_AUDIENCES, default: 'all' },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
supportVideoSchema.index({ published: 1, audience: 1, order: 1 });

module.exports = {
  SupportTicket: mongoose.model('SupportTicket', supportTicketSchema),
  SupportVideo: mongoose.model('SupportVideo', supportVideoSchema),
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  VIDEO_AUDIENCES,
};
