const { Video, VideoSeries } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/object');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { forViewer } = require('../utils/videoEmbed');
const { toPublicUrl, removeFile } = require('../services/storage.service');
const payments = require('../services/payment.service');
const pricing = require('../config/pricing');
const { alertAdmins } = require('../services/adminAlert.service');

const EDITABLE_FIELDS = ['title', 'description', 'category', 'tags', 'status', 'durationSeconds', 'resources', 'price'];
const MENTOR_FIELDS = 'name avatar';

// Mentors can never publish on their own. Asking for "published" submits the video for admin review, unless
// the same approved content is just being put back on sale. Returns true when the video newly entered review.
const applyStatus = (video, requested, contentChanged) => {
  const before = video.status;
  let next = requested || before;
  if (contentChanged && before === 'published' && next !== 'draft' && next !== 'archived') next = 'published';
  if (contentChanged && before === 'archived') video.set('review.approved', false);
  if (next === 'published') {
    const reapproved = (before === 'published' || before === 'archived') && !contentChanged && (video.review?.approved || before === 'published' || (video.publishedAt && video.review?.approved === undefined));
    next = reapproved ? 'published' : 'pending';
  }
  if (before === 'published' && next === 'archived') video.set('review.approved', !contentChanged);
  video.status = next;
  if (next === 'pending') {
    video.set('review.approved', false);
    video.set('review.submittedAt', new Date());
    video.set('review.rejectionReason', undefined);
  }
  return next === 'pending' && before !== 'pending';
};

const alertReview = (video, user) => alertAdmins({
  title: `Video waiting for approval: ${video.title}`,
  lines: [`${user.name} submitted the video "${video.title}" (Rs ${video.price || 0}) for review.`],
  link: '/admin/videos',
});
const SORTS = { latest: { publishedAt: -1 }, popular: { views: -1 }, most_liked: { likesCount: -1 } };

// works whether `mentor` is populated or a raw ObjectId (ObjectId._id returns itself)
const isOwner = (video, user) => Boolean(video.mentor?._id?.equals(user._id));

const findOwnVideo = async (id, user) => {
  const video = await Video.findById(id);
  if (!video) throw ApiError.notFound('Video not found');
  if (!isOwner(video, user)) throw ApiError.forbidden('You can only manage your own videos');
  return video;
};


// Premium videos: only the owner, admins and buyers (directly or via a series) get the player
// address and attached resources. Everyone else sees the listing with `locked: true`.
const present = (video, { user, owned }) => {
  const owner = isOwner(video, user);
  const unlocked = owner || user.role === 'admin' || !video.price || owned.has(String(video._id));
  const obj = owner ? (video.toObject ? video.toObject() : { ...video }) : forViewer(video);
  if (!unlocked) {
    obj.videoUrl = null;
    obj.resources = [];
  }
  obj.locked = !unlocked;
  return obj;
};

// price must be Rs 499 - 5,000; a free (price 0) video is only allowed to stay free
const checkPrice = (price, currentPrice) => {
  if (price === undefined) return;
  if (price === 0 && currentPrice === 0) return;
  if (price < pricing.VIDEO_MIN_PRICE || price > pricing.VIDEO_MAX_PRICE) {
    throw ApiError.badRequest(`Price must be between Rs ${pricing.VIDEO_MIN_PRICE} and Rs ${pricing.VIDEO_MAX_PRICE}`);
  }
};

// Uploaded file wins over externalUrl; returns null when neither was given
const resolveSource = (req) => {
  const file = req.files?.video?.[0];
  if (file) return { sourceType: 'upload', videoUrl: toPublicUrl(file) };
  if (req.body.externalUrl) return { sourceType: 'external', videoUrl: req.body.externalUrl };
  return null;
};

// POST /api/videos  (mentor, multipart: video file OR externalUrl, optional thumbnail)
const createVideo = asyncHandler(async (req, res) => {
  const source = resolveSource(req);
  if (!source) throw ApiError.badRequest('Upload a video file or provide externalUrl');

  if (req.body.price === undefined) throw ApiError.badRequest(`Set a price between Rs ${pricing.VIDEO_MIN_PRICE} and Rs ${pricing.VIDEO_MAX_PRICE}`);
  checkPrice(req.body.price, -1);

  const thumbnail = req.files?.thumbnail?.[0];
  const data = { ...pick(req.body, EDITABLE_FIELDS), ...source, mentor: req.user._id };
  if (thumbnail) data.thumbnailUrl = toPublicUrl(thumbnail);
  const requested = data.status;
  data.status = 'draft';

  const video = new Video(data);
  if (applyStatus(video, requested, false)) alertReview(video, req.user);
  await video.save();
  res.status(201).json({ success: true, data: video });
});

// GET /api/videos?category=&mentor=&q=&sort=&page=&limit=  (published only, any logged-in user)
const listVideos = asyncHandler(async (req, res) => {
  const { category, mentor, q, sort = 'latest' } = req.query;
  const pagination = getPagination(req.query);

  const filter = { status: 'published' };
  if (category) filter.category = category;
  if (mentor) filter.mentor = mentor;
  if (q) filter.$text = { $search: q };

  const [items, total] = await Promise.all([
    Video.find(filter)
      .populate('mentor', MENTOR_FIELDS)
      .sort(SORTS[sort])
      .skip(pagination.skip)
      .limit(pagination.limit),
    Video.countDocuments(filter),
  ]);

  const owned = await payments.accessibleVideoIds(req.user._id, items);
  res.json({ success: true, data: items.map((v) => present(v, { user: req.user, owned })), pagination: paginationMeta(pagination, total) });
});

// GET /api/videos/mine?status=  (mentor's own videos, every status)
const listMyVideos = asyncHandler(async (req, res) => {
  const pagination = getPagination(req.query);
  const filter = { mentor: req.user._id };
  if (req.query.status) filter.status = req.query.status;

  const [items, total] = await Promise.all([
    Video.find(filter).sort({ createdAt: -1 }).skip(pagination.skip).limit(pagination.limit),
    Video.countDocuments(filter),
  ]);

  res.json({ success: true, data: items, pagination: paginationMeta(pagination, total) });
});

// GET /api/videos/:id  (counts a view when someone other than the owner opens it)
const getVideo = asyncHandler(async (req, res) => {
  const video = await Video.findById(req.params.id).populate('mentor', MENTOR_FIELDS);
  if (!video) throw ApiError.notFound('Video not found');

  const owner = isOwner(video, req.user);
  if (video.status !== 'published' && !owner) throw ApiError.notFound('Video not found');

  if (!owner) {
    await Video.updateOne({ _id: video._id }, { $inc: { views: 1 } });
    video.views += 1;
  }
  const likedByMe = Boolean(await Video.exists({ _id: video._id, likes: req.user._id }));
  const owned = owner || !video.price || !(await payments.hasVideoAccess(req.user._id, video))
    ? new Set() : new Set([String(video._id)]);

  // published series that include this video, so a locked video can offer the bundle
  const series = await VideoSeries.find({ videos: video._id, status: 'published' }).select('title price videos').lean();

  res.json({
    success: true,
    data: {
      ...present(video, { user: req.user, owned }),
      likedByMe,
      series: series.map((s) => ({ _id: s._id, title: s.title, price: s.price, videoCount: s.videos.length })),
    },
  });
});

// PATCH /api/videos/:id  (owner; can replace video file / thumbnail)
const updateVideo = asyncHandler(async (req, res) => {
  const video = await findOwnVideo(req.params.id, req.user);
  const oldFiles = [];

  checkPrice(req.body.price, video.price);
  const { status: requested, ...fields } = pick(req.body, EDITABLE_FIELDS);
  const titleBefore = video.title;
  Object.assign(video, fields);
  let contentChanged = video.title !== titleBefore;

  const source = resolveSource(req);
  if (source && source.videoUrl !== video.videoUrl) {
    oldFiles.push(video.videoUrl);
    Object.assign(video, source);
    contentChanged = true;
  }
  const thumbnail = req.files?.thumbnail?.[0];
  if (thumbnail) {
    oldFiles.push(video.thumbnailUrl);
    video.thumbnailUrl = toPublicUrl(thumbnail);
    contentChanged = true;
  }
  // Changed content of an approved video goes back to review; everything else keeps its status
  if (applyStatus(video, requested, contentChanged)) alertReview(video, req.user);

  await video.save();
  await Promise.all(oldFiles.map(removeFile));
  res.json({ success: true, data: video });
});

// DELETE /api/videos/:id  (owner)
const deleteVideo = asyncHandler(async (req, res) => {
  const video = await findOwnVideo(req.params.id, req.user);
  await video.deleteOne();
  await Promise.all([removeFile(video.videoUrl), removeFile(video.thumbnailUrl)]);
  res.json({ success: true, message: 'Video deleted' });
});

// POST /api/videos/:id/like  (toggle)
const toggleLike = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user._id;

  const liked = await Video.updateOne(
    { _id: id, status: 'published', likes: { $ne: userId } },
    { $addToSet: { likes: userId }, $inc: { likesCount: 1 } },
  );
  let likedByMe = true;
  if (!liked.modifiedCount) {
    const unliked = await Video.updateOne(
      { _id: id, status: 'published', likes: userId },
      { $pull: { likes: userId }, $inc: { likesCount: -1 } },
    );
    if (!unliked.matchedCount) throw ApiError.notFound('Video not found');
    likedByMe = false;
  }

  const { likesCount } = await Video.findById(id).select('likesCount');
  res.json({ success: true, data: { likedByMe, likesCount } });
});

module.exports = {
  createVideo, listVideos, listMyVideos, getVideo, updateVideo, deleteVideo, toggleLike,
};
