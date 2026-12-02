const mongoose = require('mongoose');

// A discount code the admin creates for what FounderSpace sells (tool reports, videos, series, event tickets,
// mentoring sessions). The discount comes off the price the buyer pays; mentors are still paid on the full
// price, so the platform carries the discount.
const PURPOSES = ['tool_report', 'video', 'series', 'event', 'session'];

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 30 },
    description: { type: String, trim: true, maxlength: 200 },
    discountType: { type: String, enum: ['percent', 'flat'], required: true },
    value: { type: Number, required: true, min: 1 }, // percent (1-100) or rupees
    maxDiscount: { type: Number, min: 1 }, // percent coupons: cap in rupees
    appliesTo: [{ type: String, enum: PURPOSES }], // empty = everything
    minAmount: { type: Number, min: 0, default: 0 }, // price must be at least this (rupees)
    maxUses: { type: Number, min: 1 }, // total paid uses; empty = unlimited
    perUserLimit: { type: Number, min: 1, default: 1 },
    validFrom: Date,
    validUntil: Date,
    active: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Coupon', couponSchema);
module.exports.PURPOSES = PURPOSES;
