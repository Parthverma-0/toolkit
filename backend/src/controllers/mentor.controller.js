const { MentorProfile, User, Video } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/object');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { toPublicUrl, removeFile } = require('../services/storage.service');
const { alertAdmins } = require('../services/adminAlert.service');

const PROFILE_FIELDS = ['designation', 'organization', 'bio', 'yearsOfExperience', 'expertise', 'sectors', 'linkedin', 'website', 'availability', 'offerings'];
const PUBLIC_USER_FIELDS = 'name avatar';

// The mentor's own view carries their mobile number (kept on the account, never shown to founders)
const withPhone = (profile, user) => (profile ? { ...profile.toObject(), phone: user.phone || '' } : { phone: user.phone || '' });

// GET /api/mentors/me/profile
const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await MentorProfile.findOne({ user: req.user._id }).populate('user', PUBLIC_USER_FIELDS);
  res.json({ success: true, data: withPhone(profile, req.user) }); // only the phone until the mentor fills the profile in
});

// PUT /api/mentors/me/profile  (multipart, optional `photo` file) - create or update
const upsertMyProfile = asyncHandler(async (req, res) => {
  const update = pick(req.body, PROFILE_FIELDS);
  const photo = req.files?.photo?.[0];
  const existing = await MentorProfile.findOne({ user: req.user._id }).select('photo linkedin');
  // LinkedIn is mandatory: required when the profile is created, and it can't be blanked later
  const linkedin = 'linkedin' in update ? String(update.linkedin || '').trim() : existing?.linkedin;
  if (!existing && !linkedin) throw ApiError.badRequest('LinkedIn profile is required').withCode('VALIDATION_ERROR');
  if ('linkedin' in update && !linkedin) throw ApiError.badRequest('LinkedIn profile is required').withCode('VALIDATION_ERROR');
  // A profile photo is compulsory: founders choose mentors by it
  if (!photo && !existing?.photo) throw ApiError.badRequest('A profile photo is required').withCode('VALIDATION_ERROR');
  if (photo) update.photo = toPublicUrl(photo);
  // A mobile number is compulsory too; it lives on the account, taken as entered (no OTP)
  const phone = req.body.phone || req.user.phone;
  if (!phone) throw ApiError.badRequest('A mobile number is required').withCode('VALIDATION_ERROR');
  if (phone !== req.user.phone) {
    req.user.phone = phone;
    req.user.isPhoneVerified = false;
    await req.user.save();
  }

  const profile = await MentorProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: update },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).populate('user', PUBLIC_USER_FIELDS);

  if (photo && existing?.photo) await removeFile(existing.photo);

  // First time this mentor saves a profile: ask the admins to review it
  if (!existing) {
    alertAdmins({
      title: `Mentor waiting for approval: ${req.user.name}`,
      lines: [
        `${req.user.name} (${req.user.email}) has applied as a mentor and is waiting for your approval.`,
        [profile.designation, profile.organization].filter(Boolean).join(', '),
        profile.linkedin ? `LinkedIn: ${profile.linkedin}` : '',
      ].filter(Boolean),
      link: '/admin/mentors',
    });
  }
  res.json({ success: true, data: withPhone(profile, req.user) });
});

// GET /api/mentors?expertise=&sector=&q=&page=&limit=
const listMentors = asyncHandler(async (req, res) => {
  const { expertise, sector, q } = req.query;
  const pagination = getPagination(req.query);

  const userFilter = { role: 'mentor', status: 'active' };
  if (q) userFilter.name = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const userIds = await User.find(userFilter).distinct('_id');

  // Only approved mentors who have something to book appear to founders
  const filter = { user: { $in: userIds }, isVerified: true, availability: { $exists: true, $not: { $size: 0 } }, 'offerings.active': true };
  if (expertise) filter.expertise = expertise;
  if (sector) filter.sectors = sector;

  const [items, total] = await Promise.all([
    MentorProfile.find(filter)
      .populate('user', PUBLIC_USER_FIELDS)
      .sort({ yearsOfExperience: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    MentorProfile.countDocuments(filter),
  ]);

  res.json({ success: true, data: items, pagination: paginationMeta(pagination, total) });
});

// GET /api/mentors/:id  (id = mentor's user id)
const getMentor = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, role: 'mentor', status: 'active' }).select(PUBLIC_USER_FIELDS);
  if (!user) throw ApiError.notFound('Mentor not found');

  const [profile, publishedVideos] = await Promise.all([
    MentorProfile.findOne({ user: user._id, isVerified: true }),
    Video.countDocuments({ mentor: user._id, status: 'published' }),
  ]);

  if (!profile) throw ApiError.notFound('Mentor not found');
  profile.offerings = profile.offerings.filter((o) => o.active);
  res.json({ success: true, data: { user, profile, stats: { publishedVideos } } });
});

module.exports = { getMyProfile, upsertMyProfile, listMentors, getMentor };
