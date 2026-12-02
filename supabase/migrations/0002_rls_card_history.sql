-- Включает RLS и добавляет политики безопасности для таблицы card_history.
-- Пользователи могут читать/создавать/удалять только свои записи.
ALTER TABLE card_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own cards" ON card_history;
CREATE POLICY "Users read own cards"
  ON card_history
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own cards" ON card_history;
CREATE POLICY "Users insert own cards"
  ON card_history
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own cards" ON card_history;
CREATE POLICY "Users delete own cards"
  ON card_history
  FOR DELETE
  USING (auth.uid() = user_id);
