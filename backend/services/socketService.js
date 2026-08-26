const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const { sendTelegramNotification } = require('./telegramBotService');
const { sendSmsNotification } = require('./smsService');

const activeUsers = new Map();
const JWT_SECRET = process.env.JWT_SECRET || 'thikana-dev-secret';

const normalizeUserId = (value) => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') {
    const nestedId = value._id || value.id;
    if (nestedId) return normalizeUserId(nestedId);
    if (typeof value.toString === 'function') return value.toString();
    return null;
  }
  return String(value).trim();
};

const initSocketServer = (server) => {
  const io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Middleware to authenticate socket connection
  io.use((socket, next) => {
    const token = socket.handshake.auth.token || socket.handshake.query.token;
    
    if (!token) {
      return next(new Error('Authentication error'));
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      socket.userId = String(decoded.id);
      socket.data.userId = String(decoded.id);
      next();
    } catch (error) {
      return next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;
    activeUsers.set(userId, socket.id);

    const joinConversation = ({ conversationId }) => {
      if (conversationId) {
        socket.join(String(conversationId));
      }
    };

    socket.on('join-chat', joinConversation);
    socket.on('join_chat', joinConversation);
    socket.on('join_room', joinConversation);
    socket.on('join-conversation', joinConversation);

    socket.on('typing', ({ conversationId, receiverId, userName, isTyping = true }) => {
      if (!conversationId) return;
      socket.to(String(conversationId)).emit('display_typing', {
        conversationId: String(conversationId),
        userName: userName || 'User',
        isTyping: Boolean(isTyping),
      });
      socket.to(String(conversationId)).emit('user_typing', userName || 'User');

      if (receiverId) {
        const receiverSocketId = activeUsers.get(String(receiverId));
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('typing', {
            conversationId: String(conversationId),
            isTyping: Boolean(isTyping),
          });
        }
      }
    });

    socket.on('stop_typing', ({ conversationId, receiverId }) => {
      if (!conversationId) return;
      socket.to(String(conversationId)).emit('hide_typing', {
        conversationId: String(conversationId),
      });
      socket.to(String(conversationId)).emit('user_stopped_typing');

      if (receiverId) {
        const receiverSocketId = activeUsers.get(String(receiverId));
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('typing', {
            conversationId: String(conversationId),
            isTyping: false,
          });
        }
      }
    });

    socket.on('stop-typing', ({ conversationId, receiverId }) => {
      if (!conversationId) return;
      socket.to(String(conversationId)).emit('hide_typing', {
        conversationId: String(conversationId),
      });
      socket.to(String(conversationId)).emit('user_stopped_typing');

      if (receiverId) {
        const receiverSocketId = activeUsers.get(String(receiverId));
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('typing', {
            conversationId: String(conversationId),
            isTyping: false,
          });
        }
      }
    });

    const sendMessage = async ({ conversationId, senderId, receiverId, text, listingId }, callback) => {
      if (!conversationId || !senderId || !receiverId || !text || !String(text).trim()) {
        if (callback) callback({ success: false, error: 'Invalid message data' });
        return;
      }

      try {
        const cleanedText = text.trim();
        const normalizedSenderId = normalizeUserId(senderId);
        const normalizedReceiverId = normalizeUserId(receiverId);

        if (normalizedSenderId !== userId || !mongoose.Types.ObjectId.isValid(conversationId) || (listingId && !mongoose.Types.ObjectId.isValid(listingId)) || !mongoose.Types.ObjectId.isValid(normalizedSenderId) || !mongoose.Types.ObjectId.isValid(normalizedReceiverId)) {
          if (callback) callback({ success: false, error: 'Invalid conversation or recipient ID' });
          return;
        }

        const conversation = await Conversation.findOne({
          _id: conversationId,
          ...(listingId ? { propertyId: listingId } : {}),
          $or: [{ senderId: userId }, { receiverId: userId }],
        });

        if (!conversation) {
          if (callback) callback({ success: false, error: 'Conversation not found' });
          return;
        }

        const participantIds = [String(conversation.senderId), String(conversation.receiverId)];
        if (!participantIds.includes(normalizedReceiverId)) {
          if (callback) callback({ success: false, error: 'Receiver is not a conversation participant' });
          return;
        }

        const message = await Message.create({
          conversationId,
          senderId: normalizedSenderId,
          receiverId: normalizedReceiverId,
          text: cleanedText,
          isRead: false,
        });

        conversation.lastMessage = cleanedText;
        conversation.updatedAt = new Date();
        await conversation.save();

        await Notification.create({
          user_id: normalizedReceiverId,
          type: 'new_message',
          message: `New message from ${senderId}`,
          data: { conversationId: String(conversationId) },
        });

        await sendSmsNotification(normalizedReceiverId, 'Thikana BD: You have a new property message. Reply in the app to continue the conversation.');

        const messagePayload = {
          _id: message._id,
          conversationId: message.conversationId,
          senderId: message.senderId,
          receiverId: message.receiverId,
          text: message.text,
          isRead: message.isRead,
          createdAt: message.createdAt,
        };

        // Emit both event names so existing and new clients receive the message.
        io.to(String(conversationId)).emit('new-message', messagePayload);
        io.to(String(conversationId)).emit('receive_message', messagePayload);

        // Also emit to receiver's personal socket
        const receiverSocketId = activeUsers.get(normalizedReceiverId);
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('new-message', messagePayload);
          io.to(receiverSocketId).emit('receive_message', messagePayload);
        }

        try {
          await sendTelegramNotification(normalizedReceiverId, `New message from Thikana BD: ${cleanedText}`);
        } catch (err) {
          console.error('Telegram notification error:', err);
        }

        // Send success acknowledgment
        if (callback) {
          callback({ success: true, message: messagePayload });
        }
      } catch (error) {
        console.error('Socket send-message error:', error);
        if (callback) callback({ success: false, error: error.message });
      }
    };

    socket.on('send-message', sendMessage);
    socket.on('send_message', sendMessage);

    socket.on('disconnect', () => {
      if (activeUsers.get(userId) === socket.id) activeUsers.delete(userId);
    });
  });

  return io;
};

module.exports = {
  initSocketServer,
  activeUsers,
};
