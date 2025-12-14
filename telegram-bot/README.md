# RobBob Verification Bot

Telegram бот для верификации подписки на канал и выдачи кодов доступа к лаунчеру RobBob.

## Как это работает

1. Пользователь открывает бота
2. Бот проверяет, подписан ли пользователь на канал
3. Если подписан - выдаёт уникальный 8-значный код
4. Пользователь вводит код в лаунчере
5. Лаунчер отправляет код на API сервер для проверки

## Установка

### 1. Создайте бота в Telegram

1. Напишите [@BotFather](https://t.me/BotFather) в Telegram
2. Отправьте `/newbot`
3. Следуйте инструкциям для создания бота
4. Скопируйте токен бота (выглядит как `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)

### 2. Добавьте бота в канал как администратора

1. Откройте ваш канал в Telegram
2. Перейдите в настройки канала
3. Добавьте бота как администратора
4. Дайте ему только право "Просмотр сообщений" (или минимальные права)

### 3. Настройте переменные окружения

Создайте файл `.env` или установите переменные окружения:

```bash
# Обязательные
BOT_TOKEN=ваш_токен_бота
CHANNEL_ID=@username_вашего_канала

# Опциональные
CHANNEL_URL=https://t.me/username_вашего_канала
API_PORT=5000
API_HOST=0.0.0.0
CODE_EXPIRY_HOURS=24
```

### 4. Установите зависимости

```bash
cd telegram-bot
pip install -r requirements.txt
```

### 5. Запустите бота

```bash
python bot.py
```

Бот запустится и API сервер будет доступен на `http://localhost:5000`

## API Endpoints

### POST /api/verify-telegram-code

Проверка кода верификации.

**Запрос:**
```json
{
  "code": "ABC12345"
}
```

**Успешный ответ:**
```json
{
  "success": true
}
```

**Ошибка:**
```json
{
  "success": false,
  "error": "Код не найден. Получите новый код у бота."
}
```

### GET /health

Проверка состояния сервера.

**Ответ:**
```json
{
  "status": "ok"
}
```

## Настройка лаунчера

В файле `main.js` лаунчера обновите конфигурацию:

```javascript
const TELEGRAM_CONFIG = {
  channelUrl: 'https://t.me/your_channel_name',
  botUrl: 'https://t.me/your_bot_username',
  verifyApiUrl: 'http://your-server.com:5000/api/verify-telegram-code'
};
```

## Развёртывание на сервере

### Использование systemd (Linux)

Создайте файл `/etc/systemd/system/robbob-bot.service`:

```ini
[Unit]
Description=RobBob Verification Bot
After=network.target

[Service]
Type=simple
User=your_user
WorkingDirectory=/path/to/telegram-bot
Environment=BOT_TOKEN=your_token
Environment=CHANNEL_ID=@your_channel
ExecStart=/usr/bin/python3 bot.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Запуск:
```bash
sudo systemctl daemon-reload
sudo systemctl enable robbob-bot
sudo systemctl start robbob-bot
```

### Использование Docker

Создайте `Dockerfile`:

```dockerfile
FROM python:3.11-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY bot.py .

CMD ["python", "bot.py"]
```

Запуск:
```bash
docker build -t robbob-bot .
docker run -d \
  -e BOT_TOKEN=your_token \
  -e CHANNEL_ID=@your_channel \
  -p 5000:5000 \
  --name robbob-bot \
  robbob-bot
```

## Команды бота

- `/start` - Получить код верификации
- `/code` - Получить новый код
- `/help` - Справка

## База данных

Бот использует SQLite для хранения кодов. Файл `verification_codes.db` создаётся автоматически.

Структура таблицы `codes`:
- `id` - уникальный ID
- `user_id` - Telegram ID пользователя
- `username` - username пользователя
- `code` - код верификации
- `created_at` - время создания
- `used_at` - время использования
- `is_used` - использован ли код

## Безопасность

- Коды одноразовые - после использования становятся недействительными
- Коды имеют срок действия (по умолчанию 24 часа)
- Старые неиспользованные коды удаляются при запросе нового
- API поддерживает CORS для запросов из лаунчера

## Логирование

Бот логирует:
- Генерацию новых кодов
- Успешные верификации
- Ошибки API
- Ошибки проверки подписки

## Устранение проблем

### Бот не видит подписку
- Убедитесь, что бот добавлен в канал как администратор
- Проверьте, что CHANNEL_ID указан правильно (с символом @)

### API не отвечает
- Проверьте, что порт 5000 не занят
- Убедитесь, что файрвол разрешает входящие соединения

### Коды не работают
- Проверьте, что код не истёк (24 часа)
- Код должен быть использован только один раз
