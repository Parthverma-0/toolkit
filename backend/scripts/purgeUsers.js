// Deletes every non-admin user and all the data that belongs to them (startups, mentors, investors, incubators,
// sessions, payments, notifications, tickets ...). Admin accounts, tutorial videos, the curated investor
// directory and external (government / corporate) grants are kept. Uploaded files on disk / Cloudinary are NOT removed.
//
// Dry run (default, deletes nothing):   npm run users:purge
// Really delete:                        npm run users:purge -- --yes
require('dotenv').config();
const mongoose = require('mongoose');
require('../src/models');

const KEEP = new Set(['User', 'SupportVideo', 'Investor', 'Grant', 'AdminAction']);
const apply = process.argv.includes('--yes');

(async () => {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  console.log(`Database: ${mongoose.connection.name}   Mode: ${apply ? 'DELETE' : 'dry run'}`);

  const plan = [];
  for (const [name, model] of Object.entries(mongoose.models)) {
    if (KEEP.has(name)) continue;
    plan.push({ name, filter: {}, count: await model.countDocuments({}) });
  }
  plan.push({ name: 'User (non-admin)', model: mongoose.models.User, filter: { role: { $ne: 'admin' } }, count: await mongoose.models.User.countDocuments({ role: { $ne: 'admin' } }) });
  plan.push({ name: 'Grant (incubator-owned)', model: mongoose.models.Grant, filter: { providerType: 'incubator' }, count: await mongoose.models.Grant.countDocuments({ providerType: 'incubator' }) });
  console.log(`Admins kept: ${await mongoose.models.User.countDocuments({ role: 'admin' })}`);
  plan.filter((p) => p.count).forEach((p) => console.log(`  ${p.name.padEnd(28)} ${p.count}`));

  if (!apply) {
    console.log('\nNothing deleted. Re-run with  -- --yes  to delete the rows above.');
  } else {
    for (const p of plan) {
      if (!p.count) continue;
      await (p.model || mongoose.models[p.name]).deleteMany(p.filter);
    }
    console.log('\nDone.');
  }
  await mongoose.disconnect();
})().catch((err) => { console.error(`Failed: ${err.message}`); process.exit(1); });
