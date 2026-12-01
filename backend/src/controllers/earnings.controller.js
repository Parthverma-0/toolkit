const mongoose = require('mongoose');
const {
  Purchase, Payout, Payment, MentorProfile, User, MentoringSession,
} = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/object');

const round2 = (n) => Math.round((n || 0) * 100) / 100;

// { mentorId: { gross, platformFee, earned, sales } } and { mentorId: paidOut }
async function totalsByMentor(match = {}) {
  const [sales, paid] = await Promise.all([
    Purchase.aggregate([
      { $match: match },
      { $group: { _id: '$mentor', gross: { $sum: '$amount' }, platformFee: { $sum: '$platformFee' }, earned: { $sum: '$mentorEarning' }, sales: { $sum: 1 } } },
    ]),
    Payout.aggregate([
      { $match: match.mentor ? { mentor: match.mentor } : {} },
      { $group: { _id: '$mentor', paidOut: { $sum: '$amount' } } },
    ]),
  ]);
  const paidMap = Object.fromEntries(paid.map((p) => [String(p._id), p.paidOut]));
  return sales.map((s) => ({
    mentor: s._id,
    gross: round2(s.gross),
    platformFee: round2(s.platformFee),
    earned: round2(s.earned),
    sales: s.sales,
    paidOut: round2(paidMap[String(s._id)]),
    balance: round2(s.earned - (paidMap[String(s._id)] || 0)),
  }));
}

async function summaryFor(mentorId) {
  const [row] = await totalsByMentor({ mentor: new mongoose.Types.ObjectId(mentorId) });
  return row || {
    gross: 0, platformFee: 0, earned: 0, sales: 0, paidOut: 0, balance: 0,
  };
}

// GET /api/earnings  (mentor)
const getMyEarnings = asyncHandler(async (req, res) => {
  const [summary, sales, payouts, profile] = await Promise.all([
    summaryFor(req.user._id),
    Purchase.find({ mentor: req.user._id }).sort({ createdAt: -1 }).limit(100)
      .select('kind title amount platformFee mentorEarning feePercent createdAt').lean(),
    Payout.find({ mentor: req.user._id }).sort({ paidAt: -1 }).limit(50).select('amount reference note paidAt').lean(),
    MentorProfile.findOne({ user: req.user._id }).select('payoutDetails').lean(),
  ]);
  res.json({ success: true, data: { summary, sales, payouts, payoutDetails: profile?.payoutDetails || {} } });
});

// PUT /api/earnings/payout-details  (mentor)
const savePayoutDetails = asyncHandler(async (req, res) => {
  const details = pick(req.body, ['accountHolder', 'upiId', 'bankName', 'accountNumber', 'ifsc']);
  const profile = await MentorProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: { payoutDetails: details } },
    { new: true },
  );
  if (!profile) throw ApiError.notFound('Create your mentor profile first');
  res.json({ success: true, data: profile.payoutDetails });
});

// ---- admin ----------------------------------------------------------------------------------

// GET /api/admin/payments/overview  - what came in, what the platform kept, what is owed to mentors
const adminOverview = asyncHandler(async (req, res) => {
  const [rows, toolRevenue, refunds] = await Promise.all([
    totalsByMentor(),
    Payment.aggregate([
      { $match: { purpose: 'tool_report', status: 'paid' } },
      { $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    MentoringSession.find({ paymentStatus: 'refund_due' }).sort({ updatedAt: -1 }).limit(100)
      .populate('startup', 'name').populate('mentor', 'name').populate('payment', 'amount razorpayPaymentId')
      .select('topic price scheduledAt startup mentor payment cancellation').lean(),
  ]);
  const ids = rows.map((r) => r.mentor);
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: ids } }).select('name email').lean(),
    MentorProfile.find({ user: { $in: ids } }).select('user payoutDetails').lean(),
  ]);
  const userMap = Object.fromEntries(users.map((u) => [String(u._id), u]));
  const profileMap = Object.fromEntries(profiles.map((p) => [String(p.user), p.payoutDetails || {}]));

  const mentors = rows.map((r) => ({
    ...r,
    name: userMap[String(r.mentor)]?.name,
    email: userMap[String(r.mentor)]?.email,
    payoutDetails: profileMap[String(r.mentor)] || {},
  })).sort((a, b) => b.balance - a.balance);

  const sum = (key) => round2(mentors.reduce((t, m) => t + m[key], 0));
  res.json({
    success: true,
    data: {
      totals: {
        videoSales: sum('gross'),
        platformFee: sum('platformFee'),
        owedToMentors: sum('balance'),
        paidToMentors: sum('paidOut'),
        toolRevenue: toolRevenue[0]?.amount || 0,
        toolReports: toolRevenue[0]?.count || 0,
      },
      mentors,
      refundsDue: refunds,
    },
  });
});

// POST /api/admin/payments/sessions/:id/refunded  - the admin refunded the startup in Razorpay; reverses the mentor's earning
const markSessionRefunded = asyncHandler(async (req, res) => {
  const session = await MentoringSession.findOne({ _id: req.params.id, paymentStatus: 'refund_due' });
  if (!session) throw ApiError.notFound('No refund is due for this session');
  if (session.payment) {
    await Promise.all([
      Payment.updateOne({ _id: session.payment }, { status: 'refunded' }),
      Purchase.deleteOne({ payment: session.payment }),
    ]);
  }
  session.paymentStatus = 'refunded';
  await session.save();
  res.json({ success: true });
});

// POST /api/admin/payouts { mentor, amount, reference, note }
const createPayout = asyncHandler(async (req, res) => {
  const { mentor, amount, reference, note } = req.body;
  if (!(await User.exists({ _id: mentor, role: 'mentor' }))) throw ApiError.notFound('Mentor not found');
  const summary = await summaryFor(mentor);
  if (amount > summary.balance) {
    throw ApiError.badRequest(`The mentor's balance is only Rs ${summary.balance}`);
  }
  const payout = await Payout.create({
    mentor, amount, reference, note, paidBy: req.user._id,
  });
  res.status(201).json({ success: true, data: payout });
});

// GET /api/admin/payouts?mentor=
const listPayouts = asyncHandler(async (req, res) => {
  const filter = req.query.mentor ? { mentor: req.query.mentor } : {};
  const rows = await Payout.find(filter).sort({ paidAt: -1 }).limit(200).populate('mentor', 'name email').lean();
  res.json({ success: true, data: rows });
});

module.exports = {
  getMyEarnings, savePayoutDetails, adminOverview, createPayout, listPayouts, markSessionRefunded,
};
