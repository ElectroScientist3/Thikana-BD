const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  phone: String,
  homeAddress: String,
  currentLocation: String,
  familyStatus: String,
  telegramChatId: String,
  isTelegramLinked: { type: Boolean, default: false },
  telegramVerifyCode: String,
  tokens: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
