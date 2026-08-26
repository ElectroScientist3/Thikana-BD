const path = require('path');
const User = require('../models/User');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { Bot } = require('node-telegram-bot-api');

let bot = null;
let botReady = false;
let botStartupWarning = null;

const initializeTelegramBot = async () => {
  console.log('🤖 Telegram Bot initialization process starting...');
  const token = process.env.TELEGRAM_BOT_TOKEN;

  if (!token) {
    console.warn('⚠️ TELEGRAM_BOT_TOKEN not found in .env. Telegram is disabled for this server instance.');
    return null;
  }

  if (bot && botReady) {
    return bot;
  }

  if (botStartupWarning && botStartupWarning.includes('Conflict')) {
    console.warn('⚠️ Telegram bot polling is already active in another process. This server instance will keep running without a Telegram poller.');
    return null;
  }

  try {
    const botInstance = new Bot(token);
    const me = await botInstance.api.getMe();
    console.log(`✅ TELEGRAM BOT CONNECTED SUCCESSFULLY as @${me.username}`);

    bot = botInstance;
    botReady = true;

    bot.command('start', async (ctx) => {
      try {
        await ctx.reply(
          `👋 Welcome ${ctx.from?.first_name || 'User'} to Thikana BD!\n\nTo link your Telegram account with the website, send:\n/verify <6-digit-code>\n\nExample:\n/verify 123456`
        );
      } catch (err) {
        console.warn('Error sending Telegram welcome message:', err.message);
      }
    });

    bot.hears(/^\/verify(?:\s+(\d{6}))?/, async (ctx) => {
      const chatId = String(ctx.chat.id);
      const code = ctx.match?.[1] || null;

      if (!code) {
        await ctx.reply('❌ Please send a valid 6-digit code.\nExample: `/verify 123456`');
        return;
      }

      try {
        const user = await User.findOne({ telegramVerifyCode: code });

        if (!user) {
          await ctx.reply('❌ Verification code not found or expired. Please generate a fresh code from your Dashboard.');
          return;
        }

        user.telegramChatId = chatId;
        user.isTelegramLinked = true;
        user.telegramVerifyCode = '';
        await user.save();

        await ctx.reply('🎉 Success! Your Telegram account is now linked to Thikana BD.');
      } catch (error) {
        console.error('Telegram DB Verification error:', error.message);
        await ctx.reply('⚠️ Something went wrong during verification. Please try again.');
      }
    });

    bot.catch((error, ctx) => {
      console.warn('Telegram runtime error:', error?.message || error);
      if (ctx?.reply) {
        ctx.reply('⚠️ Telegram processing failed. Please try again later.').catch(() => {});
      }
    });

    try {
      const pollingPromise = bot.startPolling();
      console.log('✅ Telegram polling started successfully.');
      pollingPromise?.catch((error) => {
      const message = error?.message || String(error || '');
      botStartupWarning = message;
      botReady = false;
      bot = null;
      if (/409|Conflict|getUpdates/i.test(message)) {
        console.warn('⚠️ Telegram polling conflict detected. Another bot instance is already polling this token.');
      } else {
        console.warn('⚠️ Telegram polling stopped:', message);
      }
      });
    } catch (error) {
      const message = error?.message || String(error || '');
      botStartupWarning = message;
      botReady = false;
      bot = null;
      if (/409|Conflict|getUpdates/i.test(message)) {
        console.warn('⚠️ Telegram polling conflict detected. Another bot instance is already polling this token.');
      } else {
        console.warn('⚠️ Telegram polling stopped:', message);
      }
    }
    return bot;
  } catch (error) {
    const message = error?.message || String(error || '');
    botStartupWarning = message;
    const isPollingConflict = /409|Conflict|getUpdates/i.test(message);

    if (bot) {
      try {
        bot.stop();
      } catch (_) {}
    }

    if (isPollingConflict) {
      console.warn('⚠️ Telegram polling conflict detected. Another bot instance is already polling this token. This instance is skipping Telegram polling to avoid a startup crash.');
      botReady = false;
      bot = null;
      return null;
    }

    console.error('❌ Failed to initialize Telegram bot:', message);
    botReady = false;
    bot = null;
    return null;
  }
};

const sendTelegramNotification = async (target, message) => {
  if (!bot || !botReady || !target || !message) return false;

  try {
    const chatId = String(target).trim();
    const isDirectChatId = /^-?\d+$/.test(chatId);

    if (isDirectChatId) {
      await bot.api.sendMessage({ chat_id: chatId, text: message });
      return true;
    }

    const user = await User.findById(target);
    if (!user || !user.isTelegramLinked || !user.telegramChatId) return false;

    await bot.api.sendMessage({
      chat_id: user.telegramChatId,
      text: message,
      parse_mode: 'HTML',
    });
    return true;
  } catch (error) {
    console.warn('Failed to send Telegram notification:', error.message || error);
    return false;
  }
};

const stopTelegramBot = async () => {
  if (bot) {
    try {
      bot.stop();
    } catch (_) {}
  }
  bot = null;
  botReady = false;
};

module.exports = {
  initializeTelegramBot,
  sendTelegramNotification,
  stopTelegramBot,
};