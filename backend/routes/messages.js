const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Listing = require('../models/Listing');
const { authMiddleware } = require('../middleware/auth');
const {
  startConversation,
  sendMessage,
  getConversationMessages,
} = require('../controllers/messagesController');

const getOtherUser = (conversation, currentUserId) => {
  if (!conversation) return null;
  const senderId = conversation.senderId?._id ? conversation.senderId._id.toString() : conversation.senderId?.toString();
  const receiverId = conversation.receiverId?._id ? conversation.receiverId._id.toString() : conversation.receiverId?.toString();

  if (String(senderId) === String(currentUserId)) {
    return conversation.receiverId;
  }

  return conversation.senderId;
};

const normalizeUserId = (value) => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') {
    const nestedId = value._id || value.id || value.userId || value.user || value.ownerId || value.owner;
    if (nestedId) return normalizeUserId(nestedId);
    if (typeof value.toString === 'function') return value.toString();
    return null;
  }

  return String(value).trim();
};

// Start or get existing conversation
router.post('/start', authMiddleware, startConversation);
/* router.post('/start', authMiddleware, async (req, res) => {
  try {
    const { propertyId } = req.body;
    const currentUserId = normalizeUserId(req.userId);

    if (!propertyId) {
      return res.status(400).json({ msg: 'Property ID is required' });
    }

    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      return res.status(400).json({ msg: 'Invalid property ID' });
    }

    if (!currentUserId) {
      return res.status(401).json({ msg: 'User session is invalid' });
    }

    const listing = await Listing.findById(propertyId).select('owner_id');
    if (!listing) return res.status(404).json({ msg: 'Property not found' });

    const targetUserId = normalizeUserId(listing.owner_id);

    if (!targetUserId) {
      return res.status(400).json({ msg: 'Owner ID not found for this property' });
    }

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ msg: 'Invalid owner ID for this property' });
    }

    if (String(targetUserId) === String(currentUserId)) {
      return res.status(400).json({ msg: 'You cannot send a message to yourself' });
    }

    let conversation = await Conversation.findOne({
      propertyId,
      $or: [
        { senderId: currentUserId, receiverId: targetUserId },
        { senderId: targetUserId, receiverId: currentUserId },
      ],
    }).populate('senderId', 'name email').populate('receiverId', 'name email').populate('propertyId');

    if (!conversation) {
      conversation = new Conversation({
        propertyId,
        senderId: currentUserId,
        receiverId: targetUserId,
        lastMessage: '',
      });
      await conversation.save();

      conversation = await Conversation.findById(conversation._id)
        .populate('senderId', 'name email')
        .populate('receiverId', 'name email')
        .populate('propertyId');
    }

    res.status(200).json({
      msg: 'Conversation ready',
      conversation,
    });
  } catch (error) {
    console.error('Error starting message conversation:', error);
    res.status(500).json({ msg: 'Failed to start conversation', error: error.message });
  }
}); */

router.get('/conversations', authMiddleware, async (req, res) => {
  try {
    const conversations = await Conversation.find({
      $or: [{ senderId: req.userId }, { receiverId: req.userId }],
    })
      .sort({ updatedAt: -1 })
      .populate('propertyId', 'title area city monthly_rent_bdt')
      .populate('senderId', 'name email')
      .populate('receiverId', 'name email');

    const formatted = await Promise.all(conversations.map(async (conversation) => {
      const otherUser = getOtherUser(conversation, req.userId);
      const unreadCount = await Message.countDocuments({
        conversationId: conversation._id,
        receiverId: req.userId,
        isRead: false,
      });

      return {
        _id: conversation._id,
        propertyId: conversation.propertyId,
        otherUser,
        lastMessage: conversation.lastMessage || 'Start the conversation',
        updatedAt: conversation.updatedAt,
        unreadCount,
      };
    }));

    res.json({ conversations: formatted });
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({ msg: 'Failed to fetch conversations' });
  }
});

router.get('/', authMiddleware, async (req, res) => {
  req.url = '/conversations';
  return router.handle(req, res);
});

router.get('/:conversationId', authMiddleware, async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.conversationId,
      $or: [{ senderId: req.userId }, { receiverId: req.userId }],
    });

    if (!conversation) {
      return res.status(404).json({ msg: 'Conversation not found' });
    }

    const messages = await Message.find({ conversationId: conversation._id })
      .sort({ createdAt: 1 })
      .populate('senderId', 'name email');

    await Message.updateMany(
      { conversationId: conversation._id, receiverId: req.userId, isRead: false },
      { isRead: true }
    );

    res.json({ conversation, messages });
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({ msg: 'Failed to fetch messages' });
  }
});

router.get('/:id/messages', authMiddleware, getConversationMessages);

router.post('/send', authMiddleware, sendMessage);

router.post('/:conversationId/messages', authMiddleware, async (req, res) => {
  try {
    const { text, receiverId } = req.body;
    if (!text || !String(text).trim() || !receiverId) {
      return res.status(400).json({ msg: 'Message text and receiver are required' });
    }

    const normalizedReceiverId = normalizeUserId(receiverId);
    if (!mongoose.Types.ObjectId.isValid(req.params.conversationId) || !mongoose.Types.ObjectId.isValid(normalizedReceiverId)) {
      return res.status(400).json({ msg: 'Invalid conversation or recipient ID' });
    }

    const conversation = await Conversation.findOne({
      _id: req.params.conversationId,
      $or: [{ senderId: req.userId }, { receiverId: req.userId }],
    });
    if (!conversation) return res.status(404).json({ msg: 'Conversation not found' });

    const message = await Message.create({
      conversationId: conversation._id,
      senderId: req.userId,
      receiverId: normalizedReceiverId,
      text: String(text).trim(),
    });
    conversation.lastMessage = message.text;
    conversation.updatedAt = new Date();
    await conversation.save();

    res.status(201).json({ message });
  } catch (error) {
    console.error('Error sending conversation message:', error);
    res.status(500).json({ msg: 'Failed to send message' });
  }
});

module.exports = router;
