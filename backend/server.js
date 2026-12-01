// Local / long-running entry point. On Vercel the app is served by ./index.js instead.
require('dotenv').config();
const config = require('./src/config');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const scheduler = require('./src/services/scheduler.service');

// Keep retrying instead of crashing: a flaky network / DNS must not kill the dev server.
const boot = async (attempt = 1) => {
  try {
    await connectDB();
  } catch (err) {
    console.error(`MongoDB connection error (attempt ${attempt}): ${err.message}`);
    if (/querySrv|ENOTFOUND|ECONNREFUSED/.test(err.message)) {
      console.error('Hint: the "mongodb+srv://" lookup needs working DNS. Try another DNS server (e.g. 8.8.8.8), another network, or Atlas\'s non-SRV "mongodb://" connection string.');
    }
    setTimeout(() => boot(attempt + 1), Math.min(30000, 3000 * attempt));
    return;
  }
  app.listen(config.port, () => console.log(`Server running on port ${config.port}`));
  scheduler.start();
};
if (!config.smtp.host) console.warn(`[mail] SMTP is not configured: emails are ${config.isProd ? 'NOT delivered' : 'only printed to this console'}. Set SMTP_HOST/USER/PASS and MAIL_FROM.`);
boot();
