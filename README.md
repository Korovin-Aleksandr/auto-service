# Auto — документация проекта

Версия 0.1 · 01.12.2026 · Предварительная спецификация

Цифровой гараж и бортжурнал автомобиля с накоплением истории по VIN. Документы предназначены для помещения в Git-репозиторий проекта и использования разработчиком и AI-агентами.

## Локальный запуск

Установите зависимости через `npm ci`. Если локального `.env` ещё нет, скопируйте `.env.example` и проверьте, что `DATABASE_URL` указывает на локальную базу. Задайте `BETTER_AUTH_SECRET` (например, результат `openssl rand -base64 32`). Запустите PostgreSQL и Mailpit, примените миграции и запустите приложение:

```sh
docker compose up -d --wait postgres mailpit
npm exec -- drizzle-kit migrate
npm run dev
```

Команда `drizzle-kit migrate` применяет миграции из `drizzle/` к базе, указанной в `DATABASE_URL`. Приложение доступно на [localhost:3000](http://localhost:3000), почта локальной разработки — в [Mailpit](http://localhost:8025).

В production задайте HTTPS-адрес приложения в `BETTER_AUTH_URL` и параметры SMTP из `.env.example` в секретах сервера. Для SaM oTPravil используйте выданные провайдером доступы и TLS. На прокси и хостинге исключите запросы подтверждения и сброса пароля из журналов с полными URL.

## Содержание

| Файл | Содержание |
|---|---|
| [01-product-concept.md](docs/01-product-concept.md) | Концепция, аудитория, бизнес-модель, границы MVP |
| [02-domain-entities.md](docs/02-domain-entities.md) | Сущности, поля, связи, ограничения |
| [03-functional-requirements.md](docs/03-functional-requirements.md) | Функциональные требования по модулям с идентификаторами |
| [04-user-scenarios.md](docs/04-user-scenarios.md) | Пользовательские сценарии и критерии приёмки |
| [05-fuel-calculation.md](docs/05-fuel-calculation.md) | Согласованный алгоритм учёта топлива и тестовые примеры |
| [06-business-rules.md](docs/06-business-rules.md) | Правила целостности, доступа, приватности и достоверности |
| [07-architecture.md](docs/07-architecture.md) | Стек, FSD, серверный слой, инфраструктура |
| [08-routes-and-api.md](docs/08-routes-and-api.md) | Маршруты, предварительные операции API |
| [09-development-roadmap.md](docs/09-development-roadmap.md) | Очередность разработки, критерии готовности, отложенные задачи |
