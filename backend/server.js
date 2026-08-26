// server.js
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Routes
const authRoutes = require('./routes/auth');
const listingsRoutes = require('./routes/listings');
const listingsOwnerRoutes = require('./routes/listings-owner');
const commuteRoutes = require('./routes/commute');
const paymentsRoutes = require('./routes/payments');
const notificationsRoutes = require('./routes/notifications');
const verificationRoutes = require('./routes/verification');
const feedbackRoutes = require('./routes/feedback');
const viewingsRoutes = require('./routes/viewings');
const rentalApplicationsRoutes = require('./routes/rental-applications');
const bookingsRoutes = require('./routes/bookings');
const rentLedgerRoutes = require('./routes/rent-ledger');
const messagesRoutes = require('./routes/messages');
const Conversation = require('./models/Conversation');
const { initSocketServer } = require('./services/socketService');

// Telegram Bot Service Import
const { initializeTelegramBot, stopTelegramBot } = require('./services/telegramBotService');

const JWT_SECRET = process.env.JWT_SECRET || 'thikana-dev-secret';

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

async function startDatabase() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (mongoUri) return mongoUri;

  console.warn('No MongoDB URI configured. Starting in-memory MongoDB for development.');
  const mongoMemoryServer = await MongoMemoryServer.create();
  return mongoMemoryServer.getUri();
}

// Database Connection & Telegram Initialization
(async () => {
  try {
    const mongoUri = await startDatabase();
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('MongoDB connected successfully');

    await Conversation.collection.dropIndex('listing_1_tenant_1_owner_1').catch((error) => {
      if (error.codeName !== 'IndexNotFound' && error.code !== 27) throw error;
    });
    await Conversation.updateMany(
      {
        propertyId: { $exists: true, $ne: null },
        tenantId: { $exists: false },
        ownerId: { $exists: false },
      },
      [{ $set: { tenantId: '$senderId', ownerId: '$receiverId' } }]
    );
    await Conversation.syncIndexes();

    // Init Telegram Bot after MongoDB Connection
    await initializeTelegramBot();
  } catch (err) {
    console.error('Database/Telegram init error:', err);
  }
})();

// Cors Setup
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/listings/owner', listingsOwnerRoutes);
app.use('/api/listings', listingsRoutes);
app.use('/api/commute', commuteRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/fraud-reports', feedbackRoutes);
app.use('/api/viewings', viewingsRoutes);
app.use('/api/applications', rentalApplicationsRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/rent-ledger', rentLedgerRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/conversations', messagesRoutes);

// Dashboard test route (protected)
const jwt = require('jsonwebtoken');
app.get('/api/dashboard', (req, res) => {
  const authHeader = req.headers.authorization || req.headers.Authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader;
  if (!token) return res.status(401).json({ msg: 'No token provided' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({ msg: `Welcome to your dashboard, user ${decoded.id}` });
  } catch (err) {
    res.status(401).json({ msg: 'Invalid token' });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ msg: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ msg: 'Route not found' });
});

const PORT = process.env.PORT || 5000;
const serverInstance = app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
serverInstance.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Stop the other backend process before starting this server.`);
  } else {
    console.error('Backend server error:', error);
  }
  process.exit(1);
});
initSocketServer(serverInstance);

// Graceful Shutdown
const handleShutdown = async () => {
  console.log('\nShutting down server...');
  if (typeof stopTelegramBot === 'function') {
    await stopTelegramBot();
  }
  serverInstance.close(() => {
    console.log('Server stopped.');
    process.exit(0);
  });
};

process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);