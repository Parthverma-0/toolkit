// Seeds the curated government grants into the Grant collection (shown on the startup Grants page
// and in the admin grants list). Safe to run more than once: a grant is matched by title + provider
// and updated in place, so admin edits to other grants are never touched.
// Usage: npm run db:seed-grants
require('dotenv').config();
const mongoose = require('mongoose');
const { Grant } = require('../src/models');

const LAKH = 100000;

// Source: curated grants dataset. `note` keeps the original amount wording because the model only stores numbers.
const GRANTS = [
  {
    title: 'Startup India Seed Fund Scheme', provider: 'DPIIT / Startup India', status: 'open',
    note: 'Up to Rs 50 lakh', max: 50 * LAKH,
    stages: ['ideation', 'validation', 'mvp', 'early_traction'], sectors: [],
    eligibility: ['DPIIT-recognized startups', 'Early-stage product or service with innovation', 'Applied through approved incubators'],
    applicationUrl: 'https://seedfund.startupindia.gov.in/',
  },
  {
    title: 'NIDHI PRAYAS', provider: 'Department of Science & Technology', status: 'open',
    note: 'Up to Rs 10 lakh', max: 10 * LAKH,
    stages: ['ideation', 'validation'], sectors: ['deeptech'],
    eligibility: ['Indian innovators and startups developing prototypes', 'Apply through PRAYAS centres'],
    applicationUrl: 'https://nidhi-prayas.org/',
  },
  {
    title: 'Uttar Pradesh Startup Seed Fund', provider: 'Government of Uttar Pradesh', status: 'upcoming',
    note: 'Up to Rs 10 lakh or more as per policy/call', max: 10 * LAKH,
    stages: ['ideation', 'validation', 'mvp'], sectors: [],
    eligibility: ['UP-recognized startups and incubated startups under policy criteria'],
    applicationUrl: 'https://startup.up.gov.in/',
  },
  {
    title: 'Uttar Pradesh Innovation Fund Startup Grant', provider: 'Government of Uttar Pradesh', status: 'upcoming',
    note: 'Call-specific amount',
    stages: ['validation', 'mvp'], sectors: [],
    eligibility: ['UP startups under active innovation/startup fund calls'],
    applicationUrl: 'https://startup.up.gov.in/',
  },
  {
    title: 'Telangana Startup Innovation Grant', provider: 'Government of Telangana / T-Hub', status: 'upcoming',
    note: 'Call-specific amount',
    stages: ['validation', 'mvp', 'early_traction'], sectors: [],
    eligibility: ['Telangana startups under active state/partner innovation calls'],
    applicationUrl: 'https://t-hub.co/',
  },
  {
    title: 'Rajasthan iStart Idea Grant', provider: 'Government of Rajasthan', status: 'upcoming',
    note: 'Idea-stage support',
    stages: ['ideation'], sectors: [],
    eligibility: ['Eligible Rajasthan innovators and startups'],
    applicationUrl: 'https://istart.rajasthan.gov.in/',
  },
  {
    title: 'Rajasthan iStart Seed Grant', provider: 'Government of Rajasthan', status: 'upcoming',
    note: 'Up to Rs 25 lakh, policy-based', max: 25 * LAKH,
    stages: ['validation', 'mvp', 'early_traction'], sectors: [],
    eligibility: ['iStart-recognized Rajasthan startups'],
    applicationUrl: 'https://istart.rajasthan.gov.in/',
  },
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  let created = 0;
  let updated = 0;
  for (const g of GRANTS) {
    const doc = {
      title: g.title,
      provider: g.provider,
      providerType: 'government',
      description: `${g.provider}. ${g.note}.`,
      eligibility: g.eligibility,
      sectors: g.sectors,
      stages: g.stages,
      applicationUrl: g.applicationUrl,
      status: g.status,
      amount: g.max ? { max: g.max, currency: 'INR' } : undefined,
    };
    const res = await Grant.updateOne({ title: g.title, provider: g.provider }, { $set: doc }, { upsert: true });
    if (res.upsertedCount) created += 1; else updated += 1;
  }
  console.log(`Grants: ${created} created, ${updated} updated`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
