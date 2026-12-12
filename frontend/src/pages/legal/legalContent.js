import { BUSINESS as B } from '../../constants/business.js'

const reach = `You can reach us at ${B.email}.`

export const TERMS = {
  title: 'Terms & Conditions',
  intro: `These terms govern your use of ${B.brand} (the "Platform"), operated by ${B.legalName}. By creating an account or using the Platform you agree to them.`,
  sections: [
    { h: 'The service', p: [
      `${B.brand} is an online platform for startup founders, mentors and investors. It offers AI-generated business reports (tools), mentor sessions, mentor video content, events, grant information and networking.`,
    ] },
    { h: 'Accounts', p: ['You sign in with a Google account and choose one role. One email address can hold one role. You are responsible for the activity on your account and for the accuracy of the information you provide.'] },
    { h: 'Paid services and payments', p: [
      'Some services are paid: AI tool reports, mentor videos and series, mentor sessions, and paid events. Prices are shown in Indian Rupees (INR) before you pay. Payments are processed securely by Razorpay; we do not store your card, UPI or bank details.',
      'Where a coupon is applied, the discounted price is shown before payment.',
    ] },
    { h: 'Delivery of digital services', p: [
      'All services are delivered digitally. Tool reports are generated and available in your account shortly after payment (usually within a few minutes). Videos and series unlock in your account immediately after payment. Mentor sessions and events are delivered at the time agreed with the mentor or organiser. Nothing is shipped physically.',
    ] },
    { h: 'AI-generated content', p: [
      'Reports are produced with the help of AI from the information you provide. They are meant as guidance and may contain errors. They are not legal, financial, tax or investment advice, and you should verify important decisions independently.',
    ] },
    { h: 'Mentors and investors', p: [
      'Mentors and investors are independent users. We do not guarantee any outcome from a session, introduction, investment or grant. Mentor and investor profiles are reviewed before approval, but we are not a party to arrangements made between users.',
    ] },
    { h: 'Acceptable use', p: ['You agree not to:'], list: [
      'provide false or misleading information;',
      'upload unlawful, infringing or harmful content;',
      'attempt to disrupt, copy or reverse-engineer the Platform;',
      'resell or share paid content, such as videos, outside your account.',
    ] },
    { h: 'Intellectual property', p: ['Platform design, text and software belong to us or our licensors. Reports you generate are for your own business use. Content uploaded by mentors remains theirs and is licensed to the Platform for display to buyers.'] },
    { h: 'Suspension', p: ['We may suspend or close accounts that break these terms or are used to defraud others.'] },
    { h: 'Liability', p: ['To the extent permitted by law, the Platform is provided "as is" and our total liability for any claim is limited to the amount you paid us for the service concerned.'] },
    { h: 'Governing law', p: ['These terms are governed by the laws of India. Courts at the location of our registered office have jurisdiction.'] },
    { h: 'Changes and contact', p: [`We may update these terms; the date above shows the latest version. ${reach}`] },
  ],
}

export const PRIVACY = {
  title: 'Privacy Policy',
  intro: `${B.legalName} ("we") respects your privacy. This policy explains what we collect through ${B.brand} and how we use it.`,
  sections: [
    { h: 'Information we collect', p: ['We collect:'], list: [
      'account details from Google sign-in: name, email address and profile picture;',
      'profile details you enter: startup, mentor or investor information, phone number, links and documents you upload;',
      'content you submit to tools, such as business details and pitch decks;',
      'payment records: order and payment IDs, amount and status (card, UPI and bank details are handled by Razorpay and never reach our servers);',
      'messages, support tickets and basic usage information.',
    ] },
    { h: 'How we use it', p: ['To run your account, generate reports, process payments, connect founders with mentors and investors, send service emails and notifications, prevent fraud, and improve the Platform.'] },
    { h: 'AI processing', p: ['Information you submit to a tool is sent to an AI provider only to generate your report. We do not sell it.'] },
    { h: 'Sharing', p: [
      'We share data only as needed: with Razorpay to process payments, with cloud, email and AI service providers who work for us, with other users where you choose to make your profile visible (for example a founder profile shown to investors you connect with), and with authorities when the law requires it. We do not sell personal information.',
    ] },
    { h: 'Security and retention', p: ['Sessions use secure cookies and data is stored with reputable cloud providers. We keep your data while your account is active and for as long as the law requires for payment and tax records.'] },
    { h: 'Your choices', p: [`You can view and edit your profile in the Platform, and you can ask us to correct or delete your data or close your account. ${reach}`] },
    { h: 'Cookies', p: ['We use only the cookies needed to keep you signed in.'] },
    { h: 'Changes and contact', p: [`We may update this policy; the date above shows the latest version. Questions: ${B.email}.`] },
  ],
}

export const REFUND = {
  title: 'Refund & Cancellation Policy',
  intro: 'Please read this before you pay. All services on the Platform are digital and are delivered at or soon after payment.',
  sections: [
    { h: 'AI tool reports', p: [
      'A report is generated as soon as you pay and cannot be cancelled once generation has started. If generation fails and no report is delivered, you are not charged twice: your payment is kept as a credit and used for your next attempt, or refunded to you on request.',
    ] },
    { h: 'Mentor videos and series', p: ['Videos and series unlock immediately after payment, so they are not refundable once purchased. If a video is broken or unavailable, contact us and we will fix it or refund you.'] },
    { h: 'Mentor sessions', p: ['You pay only after the mentor confirms your request. If a mentor cancels or does not attend a confirmed session, you receive a full refund or a free reschedule, as you prefer.'] },
    { h: 'Events', p: ['Paid event tickets are not refundable after purchase, except where the organiser cancels the event, in which case the ticket price is refunded in full.'] },
    { h: 'Duplicate or failed payments', p: ['If you are charged more than once or money is debited but the service is not delivered, we will refund the extra or undelivered amount in full.'] },
    { h: 'How to request a refund', p: [`Write to ${B.email} within 7 days of the payment with your registered email and payment ID. Approved refunds are returned to the original payment method within 5 to 7 working days.`] },
    { h: 'Cancelling your account', p: ['You can stop using the Platform at any time. Cancelling your account does not entitle you to a refund for services already delivered.'] },
  ],
}
