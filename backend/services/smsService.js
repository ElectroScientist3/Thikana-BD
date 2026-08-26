const axios = require('axios');
const User = require('../models/User');

const sendSmsNotification = async (targetUserId, message) => {
  const apiUrl = process.env.SMS_API_URL;
  const apiKey = process.env.SMS_API_KEY;
  if (!apiUrl || !apiKey || !targetUserId || !message) return false;

  try {
    const user = await User.findById(targetUserId).select('phone');
    if (!user?.phone) return false;

    await axios.post(apiUrl, {
      api_key: apiKey,
      sender_id: process.env.SMS_SENDER_ID || 'ThikanaBD',
      to: user.phone,
      message,
    }, {
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    });
    return true;
  } catch (error) {
    console.warn('SMS notification failed:', error.response?.data || error.message || error);
    return false;
  }
};

module.exports = { sendSmsNotification };