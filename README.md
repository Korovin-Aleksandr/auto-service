# Auto — документация проекта

Цифровой гараж и бортжурнал автомобиля с накоплением истории по VIN. Документы находятся в Git-репозитории проекта и используются разработчиками и AI-агентами.

## Локальный запуск

Требуется Node.js `>= 22.18.0` и Docker Compose.

Установите зависимости через `npm ci`. Если локального `.env` ещё нет, скопируйте `.env.example` в `.env`, проверьте `DATABASE_URL` и `S3_*`, и задайте `BETTER_AUTH_SECRET` (например, `openssl rand -base64 32`). Запустите PostgreSQL, Mailpit и RustFS (S3-совместимое хранилище), примените миграции и запустите приложение:

```sh
docker compose up -d --wait postgres mailpit rustfs
node --env-file=.env ./node_modules/drizzle-kit/bin.cjs migrate
npm run dev
```

- Приложение: [localhost:3000](http://localhost:3000)
- Локальная почта (Mailpit): [localhost:8025](http://localhost:8025)
- Локальное S3-хранилище (RustFS Console): [localhost:9001](http://localhost:9001) (бакет создаётся приложением автоматически в dev-режиме; в production бакет создаётся заранее приватным)

### Полезные команды

```sh
npm run lint          # ESLint (включая проверку границ FSD)
npx tsc --noEmit      # Проверка типов TypeScript
npm run build         # Production-сборка Next.js (standalone)
npm test              # Юнит-тесты (node --test)
node --env-file=.env ./node_modules/drizzle-kit/bin.cjs generate --name <migration_name>
```

## Гараж, справочник и админ-панель

Миграции `0002_garage_catalog.sql` и `0003_journal_mileage.sql` создают стартовый справочник марок/моделей и категорий событий. Аккаунт с ролью `admin` и подтверждённым email получает доступ к `/admin` (управление пользователями, автомобилями, периодами владения, справочником и аудит). Регистрация создаёт пользователей с ролью `user`; повысить существующий аккаунт можно в PostgreSQL:

```sql
UPDATE "user" SET role = 'admin', email_verified = true WHERE email = 'admin@example.com';
```

Либо создать нового администратора напрямую через CLI-скрипт (интерактивно или через переменные `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`):

```sh
npm run admin:create
```

Укажите `SUPPORT_EMAIL` в окружении, чтобы при конфликте VIN и на экране настроек владения отображалась ссылка на поддержку.

## Production-развёртывание и резервное копирование

Для production предусмотрены `Dockerfile` (multi-stage standalone-сборка) и `compose.prod.yml` (PostgreSQL без публикации порта наружу, приложение слушает `127.0.0.1:3000` за TLS reverse-proxy):

1. Задайте HTTPS-адрес в `BETTER_AUTH_URL`, настройте `BETTER_AUTH_TRUSTED_PROXIES` / `BETTER_AUTH_IP_HEADERS` под ваш reverse-proxy (обязательно для корректного rate-limiting Better Auth) и параметры SMTP ([SaM oTPravil](https://samotpravil.ru/smtp-basic)) и приватного S3-бакета (`S3_FORCE_PATH_STYLE=false` для virtual-hosted-style).
2. На прокси исключите запросы `/verify-email`, `/reset-password` и `/api/auth/reset-password/*` из логов с полными URL.
3. Примените миграции (`drizzle-kit migrate`), затем запустите стек:

```sh
docker compose -f compose.prod.yml up -d --build
```

### Резервное копирование и восстановление

- **PostgreSQL (создание дампа):**
  ```sh
  docker exec auto-service-postgres-prod pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > "backup_$(date +%F_%H%M).dump"
  ```
- **PostgreSQL (восстановление на тестовую/новую БД):**
  ```sh
  docker exec -i auto-service-postgres-prod pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists < backup.dump
  ```
- **S3-вложения:** включите версионирование/репликацию приватного бакета у S3-провайдера либо регулярную синхронизацию (`aws s3 sync` / `rclone sync`) в отдельное резервное хранилище. Регулярно проверяйте восстановление на изолированном стенде.

## Содержание документации

| Файл | Содержание |
|---|---|
| [01-product-concept.md](docs/01-product-concept.md) | Концепция, аудитория, бизнес-модель, границы MVP |
| [02-domain-entities.md](docs/02-domain-entities.md) | Сущности, поля, связи, ограничения |
| [03-functional-requirements.md](docs/03-functional-requirements.md) | Функциональные требования по модулям с идентификаторами |
| [04-user-scenarios.md](docs/04-user-scenarios.md) | Пользовательские сценарии и критерии приёмки |
| [05-fuel-calculation.md](docs/05-fuel-calculation.md) | Согласованный алгоритм учёта топлива и тестовые примеры |
| [06-business-rules.md](docs/06-business-rules.md) | Правила целостности, доступа, приватности и достоверности |
| [07-architecture.md](docs/07-architecture.md) | Стек, FSD, серверный слой, инфраструктура |
| [08-routes-and-api.md](docs/08-routes-and-api.md) | Маршруты, контракты API |
| [09-development-roadmap.md](docs/09-development-roadmap.md) | Очередность разработки, критерии готовности, отложенные задачи |
| [10-layer-structure.md](docs/10-layer-structure.md) | Детальная структура FSD-слоёв и соглашения |
| [11-redesign-plan.md](docs/11-redesign-plan.md) | План переделки интерфейса под новые макеты (выполнен) |
