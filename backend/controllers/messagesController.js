const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Listing = require('../models/Listing');

const isObjectId = (value) => mongoose.Types.ObjectId.isValid(value);

const getParticipantIds = (conversation) => [
  String(conversation.senderId),
  String(conversation.receiverId),
];

const startConversation = async (req, res) => {
  try {
    const listingId = req.body.listingId || req.body.listing_id || req.body.propertyId;
    const tenantId = req.body.tenantId || req.body.tenant_id || req.userId;
    const requestedOwnerId = req.body.ownerId || req.body.owner_id;

    if (!req.userId || !isObjectId(req.userId)) {
      return res.status(401).json({ msg: 'A valid authenticated tenant is required' });
    }
    if (!tenantId || !isObjectId(tenantId) || String(tenantId) !== String(req.userId)) {
      return res.status(400).json({ msg: 'Tenant ID does not match the authenticated user' });
    }

    const currentUserId = String(req.userId);

    if (!listingId || !isObjectId(listingId)) {
      return res.status(400).json({ msg: 'A valid listing_id is required' });
    }

    const listing = await Listing.findById(listingId).select('owner_id');
    if (!listing) return res.status(404).json({ msg: 'Listing not found' });

    if (!listing.owner_id || !isObjectId(listing.owner_id)) {
      return res.status(400).json({ msg: 'Listing has no valid owner ID' });
    }

    const ownerId = String(listing.owner_id);
    if (requestedOwnerId && (!isObjectId(requestedOwnerId) || String(requestedOwnerId) !== ownerId)) {
      return res.status(400).json({ msg: 'Owner ID does not match the listing owner' });
    }
    if (ownerId === currentUserId) {
      return res.status(400).json({ msg: 'Owners cannot start a conversation with themselves' });
    }

    let conversation = await Conversation.findOne({
      propertyId: listingId,
      tenantId,
      ownerId,
    });

    if (!conversation) {
      conversation = await Conversation.create({
        propertyId: listingId,
        tenantId,
        ownerId,
        senderId: tenantId,
        receiverId: ownerId,
      });
    }

    const populatedConversation = await Conversation.findById(conversation._id)
      .populate('senderId', 'name email phone')
      .populate('receiverId', 'name email phone')
      .populate('propertyId');

    if (!populatedConversation?._id) {
      return res.status(500).json({ msg: 'Conversation was not returned after creation' });
    }

    return res.status(200).json({
      msg: 'Conversation ready',
      conversation: populatedConversation,
    });
  } catch (error) {
    console.error('Start conversation error:', error);
    return res.status(500).json({ msg: 'Failed to start conversation', error: error.message });
  }
};

const sendMessage = async (req, res) => {
  try {
    const conversationId = req.body.conversation_id || req.body.conversationId;
    const text = String(req.body.text || '').trim();

    if (!conversationId || !isObjectId(conversationId)) {
      return res.status(400).json({ msg: 'A valid conversation_id is required' });
    }
    if (!text) return res.status(400).json({ msg: 'Message text is required' });

    const conversation = await Conversation.findOne({
      _id: conversationId,
      $or: [{ senderId: req.userId }, { receiverId: req.userId }],
    });
    if (!conversation) {
      return res.status(403).json({ msg: 'You are not a participant in this conversation' });
    }

    const [senderId, receiverId] = getParticipantIds(conversation);
    const message = await Message.create({
      conversationId: conversation._id,
      senderId,
      receiverId,
      text,
    });

    conversation.lastMessage = text;
    conversation.updatedAt = new Date();
    await conversation.save();

    return res.status(201).json({ message });
  } catch (error) {
    console.error('Send message error:', error);
    return res.status(500).json({ msg: 'Failed to send message' });
  }
};

const getConversationMessages = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ msg: 'Invalid conversation ID' });

    const conversation = await Conversation.findOne({
      _id: id,
      $or: [{ senderId: req.userId }, { receiverId: req.userId }],
    });
    if (!conversation) return res.status(404).json({ msg: 'Conversation not found' });

    const messages = await Message.find({ conversationId: conversation._id })
      .populate('senderId', 'name email')
      .sort({ createdAt: 1 });

    await Message.updateMany(
      { conversationId: conversation._id, receiverId: req.userId, isRead: false },
      { isRead: true }
    );

    return res.json({ conversation, messages });
  } catch (error) {
    console.error('Get conversation messages error:', error);
    return res.status(500).json({ msg: 'Failed to fetch messages' });
  }
};

module.exports = {
  startConversation,
  sendMessage,
  getConversationMessages,
};