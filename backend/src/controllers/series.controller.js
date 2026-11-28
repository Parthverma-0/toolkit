const mongoose = require('mongoose');
const { Video, VideoSeries, Purchase } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/object');
const { forViewer } = require('../utils/videoEmbed');
const pricing = require('../config/pricing');

const EDITABLE = ['title', 'description', 'thumbnailUrl', 'videos', 'price', 'status'];
const MENTOR_FIELDS = 'name avatar';
const VIDEO_CARD_FIELDS = 'title thumbnailUrl durationSeconds category price status';

const isOwner = (series, user) => String(series.mentor?._id || series.mentor) === String(user._id);

// A series needs 2-10 distinct videos that all belong to the mentor
async function checkVideos(ids, mentorId) {
  const unique = [...new Set((ids || []).map(String))];
  if (unique.length < pricing.SERIES_MIN_VIDEOS || unique.length > pricing.SERIES_MAX_VIDEOS) {
    throw ApiError.badRequest(`A series has ${pricing.SERIES_MIN_VIDEOS} to ${pricing.SERIES_MAX_VIDEOS} videos`);
  }
  if (!unique.every((id) => mongoose.isValidObjectId(id))) throw ApiError.badRequest('Invalid video in series');
  const found = await Video.find({ _id: { $in: unique }, mentor: mentorId }).select('_id status');
  if (found.length !== unique.length) throw ApiError.badRequest('A series can only contain your own videos');
  return { ids: unique, videos: found };
}

const checkPrice = (price) => {
  if (!Number.isInteger(price) || price < pricing.VIDEO_MIN_PRICE || price > pricing.SERIES_MAX_PRICE) {
    throw ApiError.badRequest(`Series price must be between Rs ${pricing.VIDEO_MIN_PRICE} and Rs ${pricing.SERIES_MAX_PRICE}`);
  }
};

// A published series can only hold published videos, otherwise buyers could not open them
const checkPublishable = (status, videos) => {
  if (status === 'published' && videos.some((v) => v.status !== 'published')) {
    throw ApiError.badRequest('Publish every video in the series first');
  }
};

// Series as shown to a viewer: videos in order, each locked or open depending on ownership
async function present(series, user) {
  const obj = series.toObject ? series.toObject() : series;
  const ordered = obj.videos || [];
  const owner = isOwner(obj, user);
  const bought = user.role === 'startup' && Boolean(await Purchase.exists({ buyer: user._id, series: obj._id }));
  const cards = ordered.map((v) => (v && v._id ? v : { _id: v }));
  return {
    ...obj,
    videos: cards,
    videoCount: cards.length,
    purchased: bought,
    unlocked: owner || bought || user.role === 'admin',
    // total if bought one by one, so the saving is visible
    separatePrice: cards.reduce((sum, v) => sum + (v.price || 0), 0),
  };
}

// POST /api/series
const createSeries = asyncHandler(async (req, res) => {
  const data = pick(req.body, EDITABLE);
  checkPrice(data.price);
  const { ids, videos } = await checkVideos(data.videos, req.user._id);
  checkPublishable(data.status, videos);
  const series = await VideoSeries.create({
    ...data, videos: ids, mentor: req.user._id, publishedAt: data.status === 'published' ? new Date() : undefined,
  });
  res.status(201).json({ success: true, data: series });
});

// GET /api/series?mentor=  (published, any logged-in user)
const listSeries = asyncHandler(async (req, res) => {
  const filter = { status: 'published' };
  if (req.query.mentor) filter.mentor = req.query.mentor;
  const rows = await VideoSeries.find(filter).sort({ publishedAt: -1 }).limit(100)
    .populate('mentor', MENTOR_FIELDS).populate('videos', VIDEO_CARD_FIELDS);
  res.json({ success: true, data: await Promise.all(rows.map((s) => present(s, req.user))) });
});

// GET /api/series/mine
const listMySeries = asyncHandler(async (req, res) => {
  const rows = await VideoSeries.find({ mentor: req.user._id }).sort({ createdAt: -1 }).populate('videos', VIDEO_CARD_FIELDS);
  res.json({ success: true, data: await Promise.all(rows.map((s) => present(s, req.user))) });
});

// GET /api/series/:id
const getSeries = asyncHandler(async (req, res) => {
  const series = await VideoSeries.findById(req.params.id).populate('mentor', MENTOR_FIELDS).populate('videos', VIDEO_CARD_FIELDS);
  if (!series || (series.status !== 'published' && !isOwner(series, req.user) && req.user.role !== 'admin')) {
    throw ApiError.notFound('Series not found');
  }
  res.json({ success: true, data: await present(series, req.user) });
});

const findOwn = async (id, user) => {
  const series = await VideoSeries.findById(id);
  if (!series) throw ApiError.notFound('Series not found');
  if (!isOwner(series, user)) throw ApiError.forbidden('You can only manage your own series');
  return series;
};

// PATCH /api/series/:id
const updateSeries = asyncHandler(async (req, res) => {
  const series = await findOwn(req.params.id, req.user);
  const data = pick(req.body, EDITABLE);
  if (data.price !== undefined) checkPrice(data.price);
  // buyers were sold this exact set of videos
  if (data.videos && await Purchase.exists({ series: series._id })) {
    throw ApiError.conflict('This series has been bought, so its videos can no longer change. Create a new series instead.');
  }
  const ids = data.videos || series.videos;
  const { ids: checked, videos } = await checkVideos(ids, req.user._id);
  checkPublishable(data.status || series.status, videos);
  Object.assign(series, data, { videos: checked });
  if (series.status === 'published' && !series.publishedAt) series.publishedAt = new Date();
  await series.save();
  res.json({ success: true, data: series });
});

// DELETE /api/series/:id  (not once someone has bought it)
const deleteSeries = asyncHandler(async (req, res) => {
  const series = await findOwn(req.params.id, req.user);
  if (await Purchase.exists({ series: series._id })) {
    throw ApiError.conflict('This series has been bought, so it cannot be deleted. Archive it instead.');
  }
  await series.deleteOne();
  res.json({ success: true, message: 'Series deleted' });
});

module.exports = {
  createSeries, listSeries, listMySeries, getSeries, updateSeries, deleteSeries, present,
};
