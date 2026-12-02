-- Добавляет колонку form (jsonb) для восстановления полей формы
-- при открытии карточки из истории.
ALTER TABLE card_history ADD COLUMN IF NOT EXISTS form jsonb;
