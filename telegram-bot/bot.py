#!/usr/bin/env python3
"""
RobBob Verification Bot
Telegram бот для проверки подписки на канал и выдачи кодов верификации
"""

import os
import sqlite3
import secrets
import string
from datetime import datetime, timedelta
from flask import Flask, request, jsonify
from flask_cors import CORS
import threading
import logging

# Telegram imports
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup
from telegram.ext import Application, CommandHandler, CallbackQueryHandler, ContextTypes
from telegram.error import TelegramError

# Configuration
BOT_TOKEN = os.environ.get('BOT_TOKEN', 'YOUR_BOT_TOKEN_HERE')
CHANNEL_ID = os.environ.get('CHANNEL_ID', '@your_channel_name')  # Channel username with @
CHANNEL_URL = os.environ.get('CHANNEL_URL', 'https://t.me/your_channel_name')
API_PORT = int(os.environ.get('API_PORT', 5000))
API_HOST = os.environ.get('API_HOST', '0.0.0.0')
CODE_EXPIRY_HOURS = int(os.environ.get('CODE_EXPIRY_HOURS', 24))

# Logging setup
logging.basicConfig(
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    level=logging.INFO
)
logger = logging.getLogger(__name__)

# Database setup
DB_PATH = 'verification_codes.db'

def init_db():
    """Initialize SQLite database"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS codes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            username TEXT,
            code TEXT UNIQUE NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            used_at TIMESTAMP,
            is_used BOOLEAN DEFAULT 0
        )
    ''')
    conn.commit()
    conn.close()
    logger.info("Database initialized")

def generate_code(length=8):
    """Generate a random verification code"""
    chars = string.ascii_uppercase + string.digits
    return ''.join(secrets.choice(chars) for _ in range(length))

def save_code(user_id: int, username: str, code: str):
    """Save verification code to database"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Delete old unused codes for this user
    cursor.execute('DELETE FROM codes WHERE user_id = ? AND is_used = 0', (user_id,))
    
    # Insert new code
    cursor.execute(
        'INSERT INTO codes (user_id, username, code) VALUES (?, ?, ?)',
        (user_id, username, code)
    )
    conn.commit()
    conn.close()

def verify_code(code: str) -> dict:
    """Verify a code and mark it as used"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Find the code
    cursor.execute(
        'SELECT id, user_id, created_at, is_used FROM codes WHERE code = ?',
        (code.upper(),)
    )
    result = cursor.fetchone()
    
    if not result:
        conn.close()
        return {'success': False, 'error': 'Код не найден. Получите новый код у бота.'}
    
    code_id, user_id, created_at, is_used = result
    
    # Check if already used
    if is_used:
        conn.close()
        return {'success': False, 'error': 'Этот код уже был использован.'}
    
    # Check expiry
    created_time = datetime.strptime(created_at, '%Y-%m-%d %H:%M:%S')
    if datetime.now() - created_time > timedelta(hours=CODE_EXPIRY_HOURS):
        conn.close()
        return {'success': False, 'error': 'Код истёк. Получите новый код у бота.'}
    
    # Mark as used
    cursor.execute(
        'UPDATE codes SET is_used = 1, used_at = ? WHERE id = ?',
        (datetime.now().strftime('%Y-%m-%d %H:%M:%S'), code_id)
    )
    conn.commit()
    conn.close()
    
    logger.info(f"Code {code} verified for user {user_id}")
    return {'success': True}


# ============================================
# TELEGRAM BOT
# ============================================

async def check_subscription(user_id: int, context: ContextTypes.DEFAULT_TYPE) -> bool:
    """Check if user is subscribed to the channel"""
    try:
        member = await context.bot.get_chat_member(chat_id=CHANNEL_ID, user_id=user_id)
        return member.status in ['member', 'administrator', 'creator']
    except TelegramError as e:
        logger.error(f"Error checking subscription: {e}")
        return False

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /start command"""
    user = update.effective_user
    
    # Check subscription
    is_subscribed = await check_subscription(user.id, context)
    
    if is_subscribed:
        # User is subscribed, generate code
        code = generate_code()
        save_code(user.id, user.username or user.first_name, code)
        
        await update.message.reply_text(
            f"✅ *Подписка подтверждена!*\n\n"
            f"Ваш код верификации:\n\n"
            f"`{code}`\n\n"
            f"📋 Скопируйте код и вставьте его в лаунчер.\n\n"
            f"⏰ Код действителен {CODE_EXPIRY_HOURS} часов.",
            parse_mode='Markdown'
        )
        logger.info(f"Code {code} generated for user {user.id} ({user.username})")
    else:
        # User not subscribed, show subscribe button
        keyboard = [
            [InlineKeyboardButton("📢 Подписаться на канал", url=CHANNEL_URL)],
            [InlineKeyboardButton("✅ Я подписался", callback_data='check_subscription')]
        ]
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        await update.message.reply_text(
            f"👋 *Привет, {user.first_name}!*\n\n"
            f"Для получения кода верификации необходимо подписаться на наш канал.\n\n"
            f"1️⃣ Нажмите кнопку «Подписаться на канал»\n"
            f"2️⃣ Подпишитесь на канал\n"
            f"3️⃣ Вернитесь и нажмите «Я подписался»",
            parse_mode='Markdown',
            reply_markup=reply_markup
        )

async def check_subscription_callback(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle subscription check callback"""
    query = update.callback_query
    user = query.from_user
    
    await query.answer()
    
    is_subscribed = await check_subscription(user.id, context)
    
    if is_subscribed:
        # User is subscribed, generate code
        code = generate_code()
        save_code(user.id, user.username or user.first_name, code)
        
        await query.edit_message_text(
            f"✅ *Подписка подтверждена!*\n\n"
            f"Ваш код верификации:\n\n"
            f"`{code}`\n\n"
            f"📋 Скопируйте код и вставьте его в лаунчер.\n\n"
            f"⏰ Код действителен {CODE_EXPIRY_HOURS} часов.",
            parse_mode='Markdown'
        )
        logger.info(f"Code {code} generated for user {user.id} ({user.username})")
    else:
        keyboard = [
            [InlineKeyboardButton("📢 Подписаться на канал", url=CHANNEL_URL)],
            [InlineKeyboardButton("✅ Я подписался", callback_data='check_subscription')]
        ]
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        await query.edit_message_text(
            f"❌ *Вы ещё не подписаны на канал*\n\n"
            f"Пожалуйста, подпишитесь на канал и попробуйте снова.",
            parse_mode='Markdown',
            reply_markup=reply_markup
        )

async def get_code(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /code command - get a new code"""
    await start(update, context)

async def help_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /help command"""
    await update.message.reply_text(
        "*Как получить код верификации:*\n\n"
        "1️⃣ Подпишитесь на наш канал\n"
        "2️⃣ Отправьте команду /start\n"
        "3️⃣ Скопируйте полученный код\n"
        "4️⃣ Вставьте код в лаунчер RobBob\n\n"
        "*Команды:*\n"
        "/start - Получить код\n"
        "/code - Получить новый код\n"
        "/help - Справка",
        parse_mode='Markdown'
    )


# ============================================
# FLASK API SERVER
# ============================================

app = Flask(__name__)
CORS(app)  # Enable CORS for launcher requests

@app.route('/api/verify-telegram-code', methods=['POST'])
def api_verify_code():
    """API endpoint to verify a code"""
    try:
        data = request.get_json()
        
        if not data or 'code' not in data:
            return jsonify({'success': False, 'error': 'Код не указан'}), 400
        
        code = data['code'].strip().upper()
        
        if not code:
            return jsonify({'success': False, 'error': 'Код не указан'}), 400
        
        result = verify_code(code)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f"API error: {e}")
        return jsonify({'success': False, 'error': 'Ошибка сервера'}), 500

@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({'status': 'ok'})


def run_flask():
    """Run Flask server in a separate thread"""
    app.run(host=API_HOST, port=API_PORT, debug=False, threaded=True)


# ============================================
# MAIN
# ============================================

def main():
    """Start the bot and API server"""
    # Initialize database
    init_db()
    
    # Start Flask API server in background thread
    flask_thread = threading.Thread(target=run_flask, daemon=True)
    flask_thread.start()
    logger.info(f"API server started on {API_HOST}:{API_PORT}")
    
    # Create Telegram bot application
    application = Application.builder().token(BOT_TOKEN).build()
    
    # Add handlers
    application.add_handler(CommandHandler("start", start))
    application.add_handler(CommandHandler("code", get_code))
    application.add_handler(CommandHandler("help", help_command))
    application.add_handler(CallbackQueryHandler(check_subscription_callback, pattern='check_subscription'))
    
    # Start the bot
    logger.info("Starting Telegram bot...")
    application.run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == '__main__':
    main()
