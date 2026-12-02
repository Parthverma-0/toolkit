// Generates a tool report: profile context (retrieved from MongoDB) + the founder's inputs
// -> DeepSeek -> sanitized report JSON that the frontend renders as a formal PDF.
const { Founder, StartupMetric, Achievement, ToolSubmission, MentorProfile } = require('../models');
const deepseek = require('./deepseek.service');
const pdfParse = require('pdf-parse/lib/pdf-parse.js');
const ApiError = require('../utils/ApiError');
const { SCHEMA_TEXT, sanitizeReport, parseJson } = require('./reportSchema');

const humanize = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const SECTOR_LABELS = { ai_ml: 'AI / ML', iot_hardware: 'IoT / Hardware', retail_ecommerce: 'Retail / E-commerce', saas: 'SaaS', edtech: 'EdTech', fintech: 'FinTech', healthtech: 'HealthTech', agritech: 'AgriTech', foodtech: 'FoodTech', deeptech: 'DeepTech', cleantech: 'CleanTech' };
const sectorLabel = (s) => SECTOR_LABELS[s] || humanize(s);
const stageLabel = (s) => ({ mvp: 'MVP' }[s] || humanize(s));
const inr = (n) => `INR ${Number(n || 0).toLocaleString('en-IN')}`;
const monthName = (m) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];

// "Retrieval" step: everything FounderSpace knows about the startup, as plain labelled text.
// The data is small and structured, so it is queried directly instead of through embeddings.
async function buildProfileContext(startup) {
  const [founders, metrics, achievements, pastReports] = await Promise.all([
    Founder.find({ startup: startup._id }).select('fullName designation isPrimary education experience equityPercent').lean(),
    StartupMetric.find({ startup: startup._id }).sort({ 'period.year': -1, 'period.month': -1 }).limit(12).lean(),
    Achievement.find({ startup: startup._id }).sort({ date: -1 }).limit(10).lean(),
    ToolSubmission.find({ startup: startup._id, status: 'completed' }).sort({ createdAt: -1 }).limit(4).select('toolType createdAt output.subtitle').lean(),
  ]);

  const lines = [];
  const add = (label, value) => { if (value !== undefined && value !== null && String(value).trim()) lines.push(`${label}: ${value}`); };

  lines.push('## Startup');
  add('Name', startup.name);
  add('Tagline', startup.tagline);
  add('Sector', sectorLabel(startup.sector));
  add('Stage', stageLabel(startup.stage));
  add('Founded', startup.foundedOn && new Date(startup.foundedOn).getFullYear());
  add('Team size', startup.teamSize);
  add('Location', [startup.address?.city, startup.address?.state, startup.address?.country].filter(Boolean).join(', '));
  add('Website', startup.website);
  add('Registered company (CIN on file)', startup.cin ? 'Yes' : undefined);
  add('DIPP recognised', startup.dippNumber ? 'Yes' : undefined);
  add('Problem', startup.problemStatement);
  add('Solution', startup.solution);

  if (founders.length) {
    lines.push('', '## Founders');
    founders.forEach((f) => {
      const edu = (f.education || []).map((e) => [e.degree, e.institution].filter(Boolean).join(', ')).filter(Boolean).join('; ');
      const exp = (f.experience || []).map((e) => [e.role, e.company].filter(Boolean).join(' at ')).filter(Boolean).join('; ');
      lines.push(`- ${f.fullName}${f.designation ? `, ${f.designation}` : ''}${f.equityPercent ? ` (${f.equityPercent}% equity)` : ''}${edu ? `. Education: ${edu}` : ''}${exp ? `. Experience: ${exp}` : ''}`);
    });
  }

  if (metrics.length) {
    lines.push('', '## Monthly metrics logged on FounderSpace (most recent first)');
    metrics.forEach((m) => {
      const custom = m.custom ? Object.entries(m.custom).map(([k, v]) => `${k} ${v}`).join(', ') : '';
      lines.push(`- ${monthName(m.period.month)} ${m.period.year}: revenue ${inr(m.revenue)}, expenses ${inr(m.expenses)}, customers ${m.customers}, employees ${m.employees}${custom ? `, ${custom}` : ''}`);
    });
  }

  if (achievements.length) {
    lines.push('', '## Achievements');
    achievements.forEach((a) => lines.push(`- ${new Date(a.date).toISOString().slice(0, 10)} ${humanize(a.type)}: ${a.title}${a.description ? `. ${a.description}` : ''}`));
  }

  if (pastReports.length) {
    lines.push('', '## Earlier FounderSpace reports for this startup (for consistency)');
    pastReports.forEach((r) => lines.push(`- ${humanize(r.toolType)} (${new Date(r.createdAt).toISOString().slice(0, 10)}): ${r.output?.subtitle || ''}`));
  }

  return lines.join('\n');
}

// A mentor has no startup: the context is their own professional profile
async function buildMentorContext(user) {
  const profile = await MentorProfile.findOne({ user: user._id }).lean();
  const lines = ['## Mentor (the person this report is for)'];
  const add = (label, value) => { if (value !== undefined && value !== null && String(value).trim()) lines.push(`${label}: ${value}`); };
  add('Name', user.name);
  add('Designation', profile?.designation);
  add('Organisation', profile?.organization);
  add('Years of experience', profile?.yearsOfExperience);
  add('Areas of expertise', (profile?.expertise || []).map(humanize).join(', '));
  add('Sectors', (profile?.sectors || []).map(sectorLabel).join(', '));
  add('About', profile?.bio);
  lines.push('', 'This person is a mentor on the platform and may be using the tool for their own venture or to advise a startup they mentor. Treat the inputs below as describing that venture.');
  return lines.join('\n');
}

const inputsText = (tool, input) => tool.fields
  .filter((f) => f.type !== 'file' && String(input[f.name] ?? '').trim())
  .map((f) => `### ${f.label}\n${String(input[f.name]).trim()}`)
  .join('\n\n') || '(no additional inputs)';

const systemPrompt = (tool) => `You are a senior startup analyst at FounderSpace, a platform for startups and incubators in India. You write formal, complete business documents for founders.

Task: write a ${tool.name} report.
${tool.brief}

Writing rules:
- Formal British English, clear and plain. Full paragraphs, not fragments. No marketing hype, no emojis, no markdown.
- Use the startup profile and the founder's inputs as the primary facts. Never contradict them.
- When you need a figure you were not given, make a reasonable estimate, say it is an estimate, and list it under assumptions.
- Never invent facts about named real companies (funding, revenue, customers, prices). Write "not public" when unknown.
- Money in INR using lakh and crore (e.g. "INR 12 lakh", "INR 1.5 crore"). Never use the rupee symbol.
- Use plain characters only: no arrows, ticks or special symbols.
- Diagrams only where they carry numbers (budgets, forecasts, scores, market sizes). Use tables for comparisons.
- Be specific to this startup; avoid statements that would fit any company.
- You have no web access. Base market and competitor statements on general knowledge and label figures as estimates.
- Length: the whole JSON answer must stay under about 4,500 words, so keep each section focused and do not pad.

Required sections, in this order (block types in brackets):
${tool.outline.map((s, i) => `${i + 1}. ${s}`).join('\n')}
${tool.outline.length + 1}. Assumptions (bullets listing every estimate and assumption used)

${SCHEMA_TEXT}`;

// The pitch deck is read as text: DeepSeek takes no file input, so the PDF's text layer is extracted
const MAX_DECK_CHARS = 30000;
async function deckText(file) {
  let text = '';
  try {
    text = (await pdfParse(file.buffer)).text || '';
  } catch (err) {
    console.error('[toolReport] deck unreadable', err.message);
  }
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < 80) {
    throw ApiError.badRequest('We could not read any text in this deck. Export it as a text-based PDF (not scanned images) and try again.')
      .withCode('DECK_UNREADABLE');
  }
  return text.slice(0, MAX_DECK_CHARS);
}

// Runs the AI and returns a report object ready to store and render
async function generateReport({ tool, startup, user, input, file }) {
  const context = startup ? await buildProfileContext(startup) : await buildMentorContext(user);
  const sections = [
    `# ${startup ? 'Startup profile' : 'Mentor profile'} (from FounderSpace)\n${context}`,
    `# Founder's inputs for this report\n${inputsText(tool, input)}`,
  ];
  if (file) sections.push(`# Text of the attached pitch deck (${file.originalname}), page by page\n${await deckText(file)}`);
  sections.push(`Write the ${tool.name} report now as the JSON object described.`);

  const result = await deepseek.generate({ system: systemPrompt(tool), user: sections.join('\n\n'), json: true });
  const parsed = parseJson(result.text);
  const report = parsed && sanitizeReport(parsed, tool.name);
  if (!report || report.sections.length < 2) {
    console.error('[toolReport] unusable output', result.finishReason, String(result.text).slice(0, 300));
    throw new ApiError(502, 'The report came back incomplete. Please try again.').withCode('AI_FAILED');
  }

  return {
    ...report,
    tool: tool.name,
    startup: startup
      ? { name: startup.name, sector: sectorLabel(startup.sector), stage: stageLabel(startup.stage) }
      : { name: user.name, sector: '', stage: '' },
    sources: [],
    model: result.model,
  };
}

module.exports = { generateReport, buildProfileContext };
