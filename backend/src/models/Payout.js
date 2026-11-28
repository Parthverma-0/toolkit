const mongoose = require('mongoose');

// Money the platform has paid out to a mentor (bank / UPI transfer made outside the app and
// recorded by an admin). Balance = sum(Purchase.mentorEarning) - sum(Payout.amount).
const payoutSchema = new mongoose.Schema(
  {
    mentor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 1 },
    reference: { type: String, trim: true, maxlength: 100 }, // UTR / transaction id
    note: { type: String, trim: true, maxlength: 500 },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    paidAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

payoutSchema.index({ mentor: 1, paidAt: -1 });

module.exports = mongoose.model('Payout', payoutSchema);
