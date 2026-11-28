require('dotenv').config();

const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json({ limit: '12mb' }));

const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.AI_API_KEY;
const BASE_URL = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const MODEL = process.env.AI_MODEL || 'gpt-4o-mini';

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(API_KEY) });
});

async function askAI(messages) {
  if (!API_KEY) throw new Error('На сервере не настроен AI_API_KEY');
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ model: MODEL, messages, temperature: 0.65 })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `Ошибка AI-провайдера: ${response.status}`);
  return data.choices?.[0]?.message?.content || '';
}

app.post('/api/generate', async (req, res) => {
  try {
    const p = req.body || {};
    if (!String(p.name || '').trim()) return res.status(400).json({ error: 'Укажите название товара' });
    const prompt = [
      `Площадка: ${p.market || 'не указана'}`,
      `Название: ${p.name}`,
      `Категория: ${p.category || 'не указана'}`,
      `Бренд: ${p.brand || 'не указан'}`,
      `Характеристики: ${p.features || 'не указаны'}`,
      `Аудитория: ${p.audience || 'не указана'}`,
      `Ключевые слова: ${p.keywords || 'подбери релевантные'}`,
      `Стиль: ${p.tone || 'универсальный'}`,
      `Объём: ${p.length || 'стандартный'}`
    ].join('\n');
    const text = await askAI([
      { role: 'system', content: 'Ты профессиональный SEO-копирайтер маркетплейсов. Пиши на русском. Не выдумывай характеристики и комплектацию. Дай готовые название, описание, преимущества и SEO-ключи.' },
      { role: 'user', content: prompt }
    ]);
    res.json({ text });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Не удалось создать карточку' });
  }
});

app.post('/api/analyze-image', async (req, res) => {
  try {
    const { image, ...p } = req.body || {};
    if (!image || typeof image !== 'string' || !image.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Выберите изображение в формате JPG, PNG или WebP' });
    }
    const analysis = await askAI([{
      role: 'user',
      content: [
        { type: 'text', text: `Проанализируй фото товара для карточки маркетплейса ${p.market || ''}. Название: ${p.name || 'не указано'}. Опиши только то, что действительно видно. Не угадывай скрытые характеристики. Ответ на русском.` },
        { type: 'image_url', image_url: { url: image } }
      ]
    }]);
    res.json({ analysis });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Не удалось проанализировать фото' });
  }
});

app.listen(PORT, () => console.log(`Cardmaker AI server listening on ${PORT}`));
