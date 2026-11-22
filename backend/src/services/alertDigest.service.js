// Weekly email to each incubator head with what needs attention (the in-app alert feed, as email).
const { Incubator, User } = require('../models');
const { buildAlerts } = require('./crmAlerts.service');
const { sendEmail } = require('./messaging.service');

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const sendDigests = async () => {
  const sent = [];
  const incubators = await Incubator.find({ status: 'active', 'settings.emailAlerts': { $ne: false } });
  for (const incubator of incubators) {
    // eslint-disable-next-line no-await-in-loop
    const [alerts, head] = await Promise.all([buildAlerts(incubator), User.findOne({ _id: { $in: incubator.members }, incubatorRole: 'head' }).select('name email')]);
    const urgent = alerts.filter((a) => a.severity !== 'info');
    if (!head || !urgent.length) continue; // eslint-disable-line no-continue
    const lines = urgent.slice(0, 25).map((a) => `${a.severity === 'critical' ? '[Urgent] ' : ''}${a.title}${a.detail ? ` - ${a.detail}` : ''}`);
    // eslint-disable-next-line no-await-in-loop
    await sendEmail({
      to: head.email,
      subject: `${incubator.name}: ${urgent.length} item${urgent.length === 1 ? '' : 's'} need attention`,
      text: `Items that need attention at ${incubator.name}:\n\n${lines.join('\n')}\n\nOpen your dashboard to see the full list.`,
      html: `<p>Items that need attention at <strong>${escapeHtml(incubator.name)}</strong>:</p><ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul><p>Open your dashboard to see the full list.</p>`,
    }).catch((err) => console.error(`[alerts] ${incubator.name}: ${err.message}`));
    sent.push(String(incubator._id));
  }
  return sent;
};

module.exports = { sendDigests };
