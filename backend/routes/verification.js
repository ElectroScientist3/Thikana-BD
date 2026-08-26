const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Listing = require('../models/Listing');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { sendTelegramNotification } = require('../services/telegramBotService');
const { virtualCheckDocuments } = require('../services/virtualVerificationService');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

const uploadDir = path.join(__dirname, '../uploads/verification');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || 'document');
    const base = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${base}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'application/pdf', 'image/jpg'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, and PDF documents are allowed.'));
    }
  }
});

const verifyListingIfEligible = async (listing) => {
  const virtualCheck = virtualCheckDocuments({
    documents: listing.verificationDocs || [],
    photos: listing.images || [],
  });
  const isPhoneVerified = Boolean((await User.findById(listing.owner_id).select('isTelegramLinked'))?.isTelegramLinked);

  if (!listing.isVerified && virtualCheck.isVerified && isPhoneVerified) {
    console.log('Virtually checking document authenticity...');
    listing.isVerified = true;
    await listing.save();
    await Notification.create({
      user_id: listing.owner_id,
      listing_id: listing._id,
      type: 'verification_done',
      message: `Verification completed for ${listing.title}.`,
    });
    await sendTelegramNotification(listing.owner_id, `🎉 Congratulations! Your property '${listing.title}' is now Verified on Thikana BD.`);
  }

  return listing;
};

router.post('/upload/:propertyId', authMiddleware, upload.fields([
  { name: 'documents', maxCount: 5 },
  { name: 'photos', maxCount: 10 },
]), async (req, res) => {
  try {
    const { propertyId } = req.params;
    const documentFiles = req.files?.documents || [];
    const photoFiles = req.files?.photos || [];

    if (!documentFiles.length && !photoFiles.length) {
      return res.status(400).json({ msg: 'At least one document or property photo is required.' });
    }

    const listing = await Listing.findById(propertyId);
    if (!listing) {
      return res.status(404).json({ msg: 'Property not found.' });
    }

    if (listing.owner_id.toString() !== req.userId) {
      return res.status(403).json({ msg: 'Not authorized to verify this property.' });
    }

    const documentUrls = documentFiles.map((file) => `/uploads/verification/${file.filename}`);
    const photoUrls = photoFiles.map((file) => `/uploads/verification/${file.filename}`);
    const verificationDocs = [...(listing.verificationDocs || []), ...documentUrls];

    listing.verificationDocs = verificationDocs;
    listing.images = [...(listing.images || []), ...photoUrls];
    listing.isDuplicateFlagged = Boolean(listing.isDuplicateFlagged);

    await listing.save();
    await verifyListingIfEligible(listing);

    res.status(200).json({
      msg: 'Property verification documents uploaded successfully.',
      listing,
      verificationDocs: listing.verificationDocs,
      isVerified: listing.isVerified,
      documentCount: listing.verificationDocs.length,
      photoCount: listing.images.length,
    });
  } catch (error) {
    console.error('Verification upload error:', error);
    res.status(500).json({ msg: 'Failed to upload verification documents.' });
  }
});

router.post('/complete/:propertyId', authMiddleware, async (req, res) => {
  try {
    const listing = await Listing.findOne({ _id: req.params.propertyId, owner_id: req.userId });
    if (!listing) return res.status(404).json({ msg: 'Property not found.' });

    await verifyListingIfEligible(listing);
    if (!listing.isVerified) {
      return res.status(400).json({ msg: 'Two documents, three photos, and Telegram verification are required.' });
    }
    res.json({ msg: 'Property is verified.', listing, isVerified: true });
  } catch (error) {
    console.error('Verification completion error:', error);
    res.status(500).json({ msg: 'Failed to complete verification.' });
  }
});

module.exports = router;
