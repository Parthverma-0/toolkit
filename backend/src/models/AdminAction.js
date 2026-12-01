const mongoose = require('mongoose');

// Audit trail of what admins did to accounts (ban, reactivate, delete, mentor approval). Never edited or removed.
const adminActionSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, enum: ['suspend', 'reactivate', 'delete', 'verify_mentor', 'unverify_mentor', 'approve_video', 'reject_video', 'verify_investor', 'reject_investor', 'investor_info_requested'], required: true },
    // The affected account. After a delete the User row is gone, so the essentials are kept here.
    target: { type: mongoose.Schema.Types.ObjectId },
    targetName: String,
    targetEmail: String,
    targetRole: String,
    reason: { type: String, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
adminActionSchema.index({ target: 1, createdAt: -1 });
adminActionSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AdminAction', adminActionSchema);
