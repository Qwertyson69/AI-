# Заметки по проекту

- **Восстановление полей формы в облачной истории** требует колонки `form jsonb` в таблице `card_history`. Примени миграцию `supabase/migrations/0001_card_form.sql` в Supabase SQL Editor. Без неё код работает (есть fallback), но поля формы не восстанавливаются из облака.
- **`russian_trusted_root_ca_pem.crt`** — корневой сертификат для TLS-подключения к Sberbank/GigaChat. Нужен на сервере (деплой); не удалять.
- **Запуск:** `npm run start` (Express на порту 3000). Dev-сервер поднимается через start_dev_server.
- **Сборка Android:** `npm run cap:sync` после изменений в `web/`; GitHub Actions (`build-apk.yml`) собирает APK автоматически при пуше в main.
