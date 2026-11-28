const mongoose = require('mongoose');

// A bundle of 2-10 of a mentor's videos sold together at one price (max Rs 5,000)
const videoSeriesSchema = new mongoose.Schema(
  {
    mentor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, maxlength: 5000 },
    thumbnailUrl: String,
    videos: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Video' }], // in watching order
    price: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
    publishedAt: Date,
  },
  { timestamps: true }
);

videoSeriesSchema.index({ mentor: 1, status: 1 });
videoSeriesSchema.index({ videos: 1 });

module.exports = mongoose.model('VideoSeries', videoSeriesSchema);
