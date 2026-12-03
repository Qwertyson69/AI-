require('dotenv').config();

const express = require('express');
const cors = require('cors');
const crypto = require('crypto');

const rateLimit = require('express-rate-limit');

const app = express();
app.set('trust proxy', 1);
const path = require('path');

const ALLOWED_ORIGINS = [
  'https://cardmaker-ai.onrender.com',
  'capacitor://localhost',
  'http://localhost:3000',
  'https://localhost'
];

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false
});

app.use(express.static(path.join(__dirname, '../web')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../web/index.html'));
});
app.use(cors({
  origin(origin, callback) {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  }
}));
app.use(express.json({ limit: '20mb' }));

const PORT = Number(process.env.PORT || 3000);
const GIGACHAT_AUTH_KEY = process.env.GIGACHAT_AUTH_KEY;
const GIGACHAT_SCOPE = process.env.GIGACHAT_SCOPE || 'GIGACHAT_API_PERS';
const GIGACHAT_MODEL = process.env.GIGACHAT_MODEL || 'GigaChat';

const OAUTH_URL = 'https://ngw.devices.sberbank.ru:9443/api/v2/oauth';
const API_BASE_URL = 'https://api.giga.chat/v1';

let cachedToken = null;
let tokenExpiresAt = 0;

const FETCH_TIMEOUT_MS = 60_000;

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/config', (_req, res) => {
  res.json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || ''
  });
});app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    provider: 'gigachat',
    aiConfigured: Boolean(GIGACHAT_AUTH_KEY)
  });
});

async function getAccessToken() {
  if (!GIGACHAT_AUTH_KEY) {
    throw new Error('На сервере не задан GIGACHAT_AUTH_KEY');
  }

  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) {
    return cachedToken;
  }

  const response = await fetchWithTimeout(OAUTH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${GIGACHAT_AUTH_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      RqUID: crypto.randomUUID()
    },
    body: new URLSearchParams({ scope: GIGACHAT_SCOPE })
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.access_token) {
    const details = data.message || data.error_description || data.error || '';
    throw new Error(`Не удалось получить токен GigaChat (${response.status}). ${details}`.trim());
  }

  cachedToken = data.access_token;

  // В ответе GigaChat expires_at передаётся Unix-временем в секундах.
  const rawExpiry = Number(data.expires_at);
  tokenExpiresAt = rawExpiry
    ? (rawExpiry < 10_000_000_000 ? rawExpiry * 1000 : rawExpiry)
    : Date.now() + 29 * 60 * 1000;

  return cachedToken;
}

async function gigachatRequest(path, options = {}) {
  const token = await getAccessToken();

  const response = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(options.headers || {})
    }
  });

  if (response.status === 401) {
    cachedToken = null;
    tokenExpiresAt = 0;
  }

  return response;
}

async function askAI(messages, model = GIGACHAT_MODEL) {
  const response = await gigachatRequest('/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.65,
      stream: false
    })
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const details = data.message || data.error?.message || data.error_description || '';
    const err = new Error(`Ошибка GigaChat (${response.status}). ${details}`.trim());
    err.status = response.status;
    throw err;
  }

  const answer = data.choices?.[0]?.message?.content;
  if (!answer) throw new Error('GigaChat вернул пустой ответ');

  return answer;
}

app.post('/api/generate', apiLimiter, async (req, res) => {
  try {
    const p = req.body || {};

    if (!String(p.name || '').trim()) {
      return res.status(400).json({ error: 'Укажите название товара' });
    }

    const productInfo = [
      `Маркетплейс: ${p.market || 'не указан'}`,
      `Название товара: ${p.name}`,
      `Категория: ${p.category || 'не указана'}`,
      `Бренд: ${p.brand || 'не указан'}`,
      `Характеристики: ${p.features || 'не указаны'}`,
      `Целевая аудитория: ${p.audience || 'не указана'}`,
      `Ключевые слова: ${p.keywords || 'подбери самостоятельно'}`
    ].join('\n');

    const text = await askAI([
      {
        role: 'system',
        content: [
          'Ты профессиональный SEO-копирайтер маркетплейсов Wildberries, Ozon и Avito.',
          'Пиши грамотным естественным русским языком.',
          'Не выдумывай характеристики, материалы, размеры, комплектацию, гарантии и свойства товара.',
          'Используй только сведения, которые сообщил пользователь.',
          'Если данных не хватает, не заполняй пробелы догадками.',
          'Подготовь готовую карточку со следующими разделами:',
          '1. SEO-название товара.',
          '2. Продающее описание.',
          '3. Основные преимущества списком.',
          '4. Характеристики — только известные.',
          '5. Поисковые ключевые слова.',
          'Учитывай особенности выбранного маркетплейса. Не обещай невозможного и не используй спам ключевыми словами.'
        ].join(' ')
      },
      { role: 'user', content: productInfo }
    ]);

    res.json({ text });
  } catch (error) {
    console.error('Ошибка генерации карточки:', error.message);
    res.status(502).json({
      error: 'Не удалось создать карточку. Попробуйте позже.'
    });
  }
});

app.post('/api/analyze-image', apiLimiter, async (req, res) => {
  let stage = 'validate';
  try {
    const { image, ...p } = req.body || {};

    if (typeof image !== 'string' || !image.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Выберите изображение JPG, PNG или WebP' });
    }

    const match = image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      return res.status(400).json({ error: 'Не удалось прочитать изображение. Используйте JPG, PNG или WebP.' });
    }

    const mimeType = match[1];
    const buffer = Buffer.from(match[2], 'base64');

    if (buffer.length > 15 * 1024 * 1024) {
      return res.status(413).json({ error: 'Фото должно быть меньше 15 МБ' });
    }

    const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimeType }), `product.${extension}`);
    form.append('purpose', 'general');

    const uploadResponse = await gigachatRequest('/files', {
      method: 'POST',
      body: form
    });

    const uploadData = await uploadResponse.json().catch(() => ({}));
    if (!uploadResponse.ok || !uploadData.id) {
      const details = uploadData.message || uploadData.error?.message || '';
      const err = new Error(`Не удалось загрузить фото в GigaChat (${uploadResponse.status}). ${details}`.trim());
      err.status = uploadResponse.status;
      throw err;
    }

    stage = 'analyze';
    const analysis = await askAI([
      {
        role: 'user',
        content: [
          `Проанализируй фотографию товара для маркетплейса ${p.market || 'не указан'}.`,
          `Название товара: ${p.name || 'не указано'}.`,
          'Опиши только то, что действительно видно на фотографии.',
          'Не угадывай бренд, материал, размеры, состав и скрытые характеристики.',
          'Отдельно перечисли видимые особенности, цвет, форму, комплектацию (только если она видна) и идеи для описания карточки.',
          'Ответ дай на русском языке.'
        ].join(' '),
        attachments: [uploadData.id]
      }
    ], 'GigaChat-2-Pro');

    res.json({ analysis });
  } catch (error) {
    console.error(`Ошибка анализа фото (этап: ${stage}):`, error.message);
    const status = Number.isInteger(error.status) && error.status >= 400 ? error.status : 502;
    res.status(status).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Cardmaker AI server listening on port ${PORT}`);
});
