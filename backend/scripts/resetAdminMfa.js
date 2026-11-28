// Lost phone? Turns off authenticator two-step for one admin so they can set it up again on their next sign-in.
// Usage: npm run admin:reset-mfa -- admin@example.com
require('dotenv').config();
const mongoose = require('mongoose');
const { User } = require('../src/models');

(async () => {
  const email = (process.argv[2] || '').toLowerCase().trim();
  if (!email) {
    console.error('Usage: npm run admin:reset-mfa -- admin@example.com');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGO_URI);
  const res = await User.updateOne(
    { email, role: 'admin' },
    { $set: { 'mfa.enabled': false, 'mfa.recoveryCodes': [], 'mfa.lastStep': -1, 'mfa.failedAttempts': 0 }, $unset: { 'mfa.secret': '', 'mfa.pendingSecret': '', 'mfa.lockedUntil': '', 'mfa.enabledAt': '' }, $inc: { tokenVersion: 1 } },
  );
  console.log(res.matchedCount ? `Two-step verification reset for ${email}. They set it up again at the next sign-in.` : `No admin found with email ${email}`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
