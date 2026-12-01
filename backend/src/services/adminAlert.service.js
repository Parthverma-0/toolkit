const { User } = require('../models');
const config = require('../config');
const { sendEmail } = require('./messaging.service');
const { notify } = require('./notification.service');

// Tell every admin about something that needs them: an in-app notification plus an email to each admin
// address (and ADMIN_ALERT_EMAIL if set). Never throws: the action that triggered it must not fail.
const alertAdmins = async ({ title, lines, link }) => {
  try {
    const admins = await User.find({ role: 'admin', status: { $in: ['active', 'invited'] } }).select('email').lean();
    const emails = [...new Set([...admins.map((a) => a.email), process.env.ADMIN_ALERT_EMAIL].filter(Boolean))];
    await Promise.all(admins.filter((a) => a._id).map((a) => notify(a._id, {
      type: 'verification', title, body: lines.join(' ').slice(0, 480), link,
    })));
    await Promise.all(emails.map((to) => sendEmail({
      to, subject: title, text: [...lines, '', `${config.clientUrl}${link || '/admin'}`].join('\n'),
    }).catch((err) => console.error(`[admin-alert] email to ${to} failed: ${err.message}`))));
  } catch (err) {
    console.error(`[admin-alert] failed: ${err.message}`);
  }
};

module.exports = { alertAdmins };
