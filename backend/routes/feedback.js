const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

const Review = require('../models/Review');
const FraudReport = require('../models/FraudReport');
const Listing = require('../models/Listing');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { authMiddleware } = require('../middleware/auth');
const { sendTelegramNotification } = require('../services/telegramBotService');

router.post('/review', authMiddleware, async (req, res) => {
  try {
    const { propertyId, rating, comment } = req.body;

    if (!propertyId || !rating) {
      return res.status(400).json({ msg: 'Property ID and rating are required.' });
    }

    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      return res.status(400).json({ msg: 'Invalid property ID.' });
    }

    const listing = await Listing.findById(propertyId).select('title owner_id');
    if (!listing) {
      return res.status(404).json({ msg: 'Property not found.' });
    }

    const safeRating = Number(rating);
    if (Number.isNaN(safeRating) || safeRating < 1 || safeRating > 5) {
      return res.status(400).json({ msg: 'Rating must be between 1 and 5.' });
    }

    const existingReview = await Review.findOne({ propertyId, userId: req.userId });
    if (existingReview) {
      return res.status(409).json({ msg: 'You already reviewed this property.' });
    }

    const review = await Review.create({
      propertyId,
      userId: req.userId,
      rating: safeRating,
      comment: String(comment || '').trim(),
    });

    await Notification.create({
      user_id: listing.owner_id,
      listing_id: listing._id,
      type: 'review_received',
      message: `⭐ New ${safeRating}-star review on '${listing.title}'`,
    });
    await sendTelegramNotification(listing.owner_id, `⭐ New ${safeRating}-star review on '${listing.title}'`);

    res.status(201).json({
      msg: 'Review submitted successfully.',
      review,
    });
  } catch (error) {
    console.error('Review submit error:', error);
    res.status(500).json({ msg: 'Failed to submit review.' });
  }
});

router.get('/review/:propertyId', async (req, res) => {
  try {
    const { propertyId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      return res.status(400).json({ msg: 'Invalid property ID.' });
    }

    const reviews = await Review.find({ propertyId })
      .sort({ createdAt: -1 })
      .populate('userId', 'name email');

    res.json({ reviews });
  } catch (error) {
    console.error('Get reviews error:', error);
    res.status(500).json({ msg: 'Failed to fetch reviews.' });
  }
});

router.post('/report', authMiddleware, async (req, res) => {
  try {
    const { propertyId, reason, description } = req.body;

    if (!propertyId || !reason || !String(description || '').trim()) {
      return res.status(400).json({ msg: 'Property ID and reason are required.' });
    }

    const listing = await Listing.findById(propertyId).select('title');
    if (!listing) return res.status(404).json({ msg: 'Property not found.' });

    const report = await FraudReport.create({
      propertyId,
      userId: req.userId,
      reason,
      description: String(description).trim(),
    });

    const admin = await User.findOne({ $or: [{ role: 'admin' }, { email: 'admin@test.com' }] }).select('_id');
    const adminTarget = admin?._id || process.env.TELEGRAM_ADMIN_ID || process.env.TELEGRAM_ADMIN_CHAT_ID || null;
    const alert = `🚨 New fraud report (${reason}) on property '${listing.title}'`;
    if (adminTarget) {
      await sendTelegramNotification(adminTarget, alert);
    }
    await Notification.create({
      user_id: req.userId,
      listing_id: listing._id,
      type: 'fraud_report_submitted',
      message: `Report submitted for '${listing.title}'.`,
    });

    res.status(201).json({
      msg: 'Fraud report submitted successfully.',
      report,
    });
  } catch (error) {
    console.error('Fraud report error:', error);
    res.status(500).json({ msg: 'Failed to submit fraud report.' });
  }
});

router.get('/my', authMiddleware, async (req, res) => {
  try {
    const reports = await FraudReport.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .populate('propertyId', 'title');
    res.json({ reports });
  } catch (error) {
    console.error('Get fraud reports error:', error);
    res.status(500).json({ msg: 'Failed to fetch fraud reports.' });
  }
});

module.exports = router;
