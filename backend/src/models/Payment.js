const mongoose = require('mongoose');

// One Razorpay order. Amounts are whole rupees.
// tool_report: the startup pays first, then spends the payment on one report (consumedAt).
// video / series: paying creates a Purchase that unlocks the content.
const paymentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, enum: ['tool_report', 'video', 'series', 'event', 'session'], required: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: 'INR' },
    description: String,
    meta: {
      toolType: String,
      video: { type: mongoose.Schema.Types.ObjectId, ref: 'Video' },
      series: { type: mongoose.Schema.Types.ObjectId, ref: 'VideoSeries' },
      event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
      session: { type: mongoose.Schema.Types.ObjectId, ref: 'MentoringSession' },
    },
    // Set when a coupon was used: `amount` is what the buyer paid, `originalAmount` the list price
    originalAmount: Number,
    discount: Number,
    coupon: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon' },
    couponCode: String,
    razorpayOrderId: { type: String, required: true, unique: true },
    razorpayPaymentId: String,
    status: { type: String, enum: ['created', 'paid', 'failed', 'refunded'], default: 'created' },
    paidAt: Date,
    // tool_report only: set when the payment has been spent on a report
    consumedAt: Date,
    consumedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ToolSubmission' },
  },
  { timestamps: true }
);

paymentSchema.index({ user: 1, createdAt: -1 });
paymentSchema.index({ user: 1, purpose: 1, 'meta.toolType': 1, status: 1, consumedAt: 1 });

module.exports = mongoose.model('Payment', paymentSchema);
