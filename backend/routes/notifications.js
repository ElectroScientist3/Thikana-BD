const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { authMiddleware } = require('../middleware/auth');
const { sendTelegramNotification } = require('../services/telegramBotService');

router.post('/generate-code', authMiddleware, async (req, res) => {
  try {
    const code = crypto.randomInt(100000, 999999).toString();
    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({ msg: 'User not found' });
    }

    user.telegramVerifyCode = code;
    user.isTelegramLinked = false;
    await user.save();

    res.json({
      msg: 'Telegram verification code generated',
      code,
    });
  } catch (error) {
    console.error('Error generating Telegram code:', error);
    res.status(500).json({ msg: 'Failed to generate Telegram verification code' });
  }
});

router.get('/status', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('isTelegramLinked telegramChatId');

    if (!user) {
      return res.status(404).json({ msg: 'User not found' });
    }

    res.json({
      linked: Boolean(user.isTelegramLinked),
      telegramChatId: user.telegramChatId || null,
    });
  } catch (error) {
    console.error('Error checking Telegram status:', error);
    res.status(500).json({ msg: 'Failed to check Telegram status' });
  }
});

router.post('/test', authMiddleware, async (req, res) => {
  try {
    const sent = await sendTelegramNotification(req.userId, '✅ Test notification from Thikana BD.');
    if (!sent) return res.status(400).json({ msg: 'Telegram is not linked or the bot is unavailable.' });
    res.json({ msg: 'Test notification sent.' });
  } catch (error) {
    console.error('Error sending Telegram test notification:', error);
    res.status(500).json({ msg: 'Failed to send test notification.' });
  }
});

router.delete('/unlink', authMiddleware, async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(req.userId, {
      $set: { isTelegramLinked: false },
      $unset: { telegramChatId: '', telegramVerifyCode: '' },
    }, { new: true });
    if (!user) return res.status(404).json({ msg: 'User not found' });
    res.json({ msg: 'Telegram unlinked.' });
  } catch (error) {
    console.error('Error unlinking Telegram:', error);
    res.status(500).json({ msg: 'Failed to unlink Telegram.' });
  }
});

// Get user's notifications
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { limit = 20, page = 1, unreadOnly = false } = req.query;
    
    const query = { user_id: req.userId };
    if (unreadOnly === 'true') {
      query.read = false;
    }
    
    const notifications = await Notification.find(query)
      .sort({ created_at: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));
      
    const total = await Notification.countDocuments(query);
    const unreadCount = await Notification.countDocuments({ 
      user_id: req.userId, 
      read: false 
    });
    
    res.json({
      notifications,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      },
      unreadCount
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error' });
  }
});

// Mark notification as read
router.patch('/:id/read', authMiddleware, async (req, res) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      user_id: req.userId
    });
    
    if (!notification) {
      return res.status(404).json({ msg: 'Notification not found' });
    }
    
    notification.read = true;
    notification.read_at = new Date();
    await notification.save();
    
    res.json({ msg: 'Notification marked as read' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error' });
  }
});

// Mark all notifications as read
router.patch('/read-all', authMiddleware, async (req, res) => {
  try {
    await Notification.updateMany(
      { user_id: req.userId, read: false },
      { read: true, read_at: new Date() }
    );
    
    res.json({ msg: 'All notifications marked as read' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: 'Server error' });
  }
});

module.exports = router;