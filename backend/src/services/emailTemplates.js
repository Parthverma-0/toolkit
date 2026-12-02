// Transactional email templates. Each returns { subject, text, html }.
// Table layout + inline styles so the mail renders the same in Gmail, Outlook and Apple Mail.

const BRAND = 'FounderSpace';
const BRAND_COLOR = '#2563eb';
const INK = '#0b1220';
const INK_SOFT = '#3d4555';

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const layout = ({ preheader, body }) => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${BRAND}</title></head>
<body style="margin:0;padding:0;background:#f3f5f9;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:${INK};">
  <span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;">${escapeHtml(preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f9;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e8f0;border-radius:12px;">
        <tr><td style="padding:28px 36px 20px;border-bottom:1px solid #e4e8f0;">
          <span style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:${INK};">Founder<span style="color:${BRAND_COLOR};">Space</span></span>
        </td></tr>
        <tr><td style="padding:28px 36px 32px;font-size:15px;line-height:24px;color:${INK_SOFT};">
          ${body}
        </td></tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
        <tr><td style="padding:18px 36px;font-size:12px;line-height:18px;color:#8a93a6;text-align:center;">
          This is an automated message from ${BRAND}. Please do not reply to this email.<br>
          &copy; ${new Date().getFullYear()} ${BRAND}. All rights reserved.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

// One-time code for verifying an email address (e.g. the startup's contact email)
const verificationCode = ({ name, code, ttlMinutes }) => {
  const greeting = name ? `Dear ${name},` : 'Hello,';
  const subject = `${code} is your ${BRAND} verification code`;

  const text = [
    greeting,
    '',
    `We received a request to verify this email address for an account on ${BRAND}.`,
    '',
    `Your verification code is: ${code}`,
    '',
    `This code is valid for ${ttlMinutes} minutes and can be used only once.`,
    `For your security, do not share this code with anyone. ${BRAND} will never ask you for it by phone, email or chat.`,
    '',
    'If you did not request this, no action is needed. You can safely ignore this email and the address will not be added.',
    '',
    'Regards,',
    `The ${BRAND} Team`,
  ].join('\n');

  const html = layout({
    preheader: `Your ${BRAND} verification code is ${code}. It expires in ${ttlMinutes} minutes.`,
    body: `
      <h1 style="margin:0 0 18px;font-size:22px;line-height:30px;font-weight:700;color:${INK};">Verify your email address</h1>
      <p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 22px;">We received a request to verify this email address for an account on ${BRAND}. Please enter the code below to complete the verification.</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
        <tr><td align="center" style="background:#edf2fd;border-radius:10px;padding:20px 12px;">
          <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:${INK_SOFT};margin-bottom:6px;">Verification code</div>
          <div style="font-family:Consolas,Menlo,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:${INK};">${escapeHtml(code)}</div>
        </td></tr>
      </table>
      <p style="margin:0 0 14px;">This code is valid for <strong style="color:${INK};">${ttlMinutes} minutes</strong> and can be used only once.</p>
      <p style="margin:0 0 14px;">For your security, do not share this code with anyone. ${BRAND} will never ask you for it by phone, email or chat.</p>
      <p style="margin:0 0 24px;">If you did not request this, no action is needed. You can safely ignore this email and the address will not be added.</p>
      <p style="margin:0;">Regards,<br><strong style="color:${INK};">The ${BRAND} Team</strong></p>`,
  });

  return { subject, text, html };
};

// Sent when the team approves a mentor or investor profile
const profileApproved = ({ name, loginUrl }) => {
  const greeting = `Dear ${name || 'Member'},`;
  const subject = `Congratulations! Your ${BRAND} profile is approved`;
  const steps = [
    'Log in to your account using the link below.',
    'Review and update your profile details.',
    "Explore the platform's features and opportunities.",
    `Start connecting and engaging with the ${BRAND} ecosystem.`,
  ];

  const text = [
    greeting,
    '',
    'Congratulations!',
    '',
    `We are pleased to inform you that your profile has been successfully reviewed and approved by the ${BRAND} team.`,
    '',
    `You can now access your ${BRAND} account and start exploring the opportunities and resources available on the platform.`,
    '',
    "What's Next?",
    ...steps.map((x) => `- ${x}`),
    '',
    `Log in: ${loginUrl}`,
    '',
    `We are excited to have you as a part of the ${BRAND} ecosystem and look forward to supporting your journey.`,
    '',
    'For any assistance, feel free to reach out to our support team.',
    '',
    'Warm Regards,',
    `Team ${BRAND}`,
    'Building Opportunities. Enabling Growth.',
  ].join('\n');

  const html = layout({
    preheader: `Your profile has been approved. You can now access your ${BRAND} account.`,
    body: `
      <h1 style="margin:0 0 18px;font-size:22px;line-height:30px;font-weight:700;color:${INK};">Congratulations!</h1>
      <p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 14px;">We are pleased to inform you that your profile has been successfully reviewed and approved by the ${BRAND} team.</p>
      <p style="margin:0 0 20px;">You can now access your ${BRAND} account and start exploring the opportunities and resources available on the platform.</p>
      <p style="margin:0 0 8px;"><strong style="color:${INK};">What&#39;s Next?</strong></p>
      <ul style="margin:0 0 24px;padding-left:20px;">
        ${steps.map((x) => `<li style="margin:0 0 6px;">${escapeHtml(x)}</li>`).join('')}
      </ul>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr>
        <td style="background:${BRAND_COLOR};border-radius:8px;"><a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:12px 26px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">Log in to ${BRAND}</a></td>
      </tr></table>
      <p style="margin:0 0 14px;">We are excited to have you as a part of the ${BRAND} ecosystem and look forward to supporting your journey.</p>
      <p style="margin:0 0 24px;">For any assistance, feel free to reach out to our support team.</p>
      <p style="margin:0;">Warm Regards,<br><strong style="color:${INK};">Team ${BRAND}</strong><br><em style="color:${INK_SOFT};">Building Opportunities. Enabling Growth.</em></p>`,
  });

  return { subject, text, html };
};

module.exports = { verificationCode, profileApproved };
