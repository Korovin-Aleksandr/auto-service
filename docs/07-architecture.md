# 07. Архитектура и инфраструктура

## Стек

| Компонент | Выбор |
|---|---|
| Fullstack | Next.js App Router, React, TypeScript |
| Формы | React Hook Form, Zod, @hookform/resolvers |
| Авторизация | Better Auth, сессии в PostgreSQL |
| БД | PostgreSQL |
| ORM/миграции | Drizzle ORM, Drizzle Kit, node-postgres (pg) |
| Инфраструктура | Docker, Docker Compose |
| Frontend | FSD, CSS Modules |
| Вспомогательные | Lucide React, clsx, date-fns; Recharts для аналитики (предложено) |
| Медиа | S3-совместимое объектное хранилище; локальный совместимый контейнер |

Один репозиторий и fullstack-монолит. Отдельный Express/NestJS, Redis, микросервисы и React Query не нужны на первоначальном этапе. Точные версии пакетов будут закреплены lock-файлом при инициализации; совместимость проверить тогда. Адаптивный mobile-first UI; PWA позже.

## Слои

```mermaid
flowchart TD
  B[Браузер] --> N[Next.js App Router]
  N --> R[React Server / Client Components]
  R --> H[Route Handlers для клиентских мутаций]
  R --> S[Серверные сервисы для Server Components]
  H --> S
  H --> A[Better Auth]
  S --> A
  S --> D[Drizzle ORM]
  A --> D
  D --> P[(PostgreSQL)]
  S --> O[(Приватное S3-хранилище)]
```

Server Components получают данные напрямую через серверные сервисы, а не вызывают HTTP API собственного приложения. Клиентские формы отправляют данные через fetch в Route Handlers. Серверная логика централизует проверки сессии, прав, валидации, транзакции, построение DTO. Server Actions можно оценить позже; не дублировать логику. Серверные модули не должны попадать в клиентский bundle.

## Предварительная структура репозитория

```text
src/
  app/
    (public)/
    (protected)/
    api/
      auth/[...all]/route.ts
      autos/
      profile/
      admin/
      vin-search/          # PUBLIC
    layout.tsx
  views/
    dashboard/
    garage/
    auto/
    journal/
    fuel/
    expenses/
    mileage/
    analytics/
    profile/
  widgets/
    header/
    sidebar/
    auto-list/
    journal-feed/
    fuel-summary/
    expense-chart/
  features/
    auth/
    create-auto/
    edit-auto/
    finish-ownership/
    create-auto-event/
    edit-auto-event/
    add-fuel-record/
    edit-fuel-record/
    add-expense/
    update-mileage/
    upload-attachment/
  entities/
    user/
    auto/
    auto-ownership/
    auto-event/
    mileage/
    expense/
    fuel/
    attachment/
  shared/
    ui/
    api/
    lib/
    config/
    types/
  server/
    auth/
    db/
      index.ts
      schema/
    users/
    autos/
    ownerships/
    events/
    mileage/
    expenses/
    fuel/
    attachments/
    analytics/
    admin/
    sharing/              # PUBLIC
    reports/              # LATER
  # schemas, DTO и pure utilities размещаются по согласованным слоям
public/
drizzle/
docs/
drizzle.config.ts
Dockerfile
compose.yml
.dockerignore
.env.example
package.json
```

Использовать `views` вместо `pages`, чтобы не конфликтовать с Next.js Pages Router. FSD-слои: app → views → widgets → features → entities → shared. Сущности БД не обязаны иметь собственный frontend-слайс. EventItem, EventCategory, EventRevision могут быть частью auto-event. `server/` отдельный слой доменной и инфраструктурной логики. Не импортировать ORM в клиентские компоненты. Геймификационные директории появятся только после проектирования механики.

## Серверные модули

Каждый домен может иметь `service.ts`, `repository.ts`, `schema.ts`, `types.ts` по мере необходимости. Не создавать формальные пустые абстракции. Валидация Zod на сервере обязательна независимо от клиентской. Для операций нескольких таблиц — Drizzle transaction. Например, FuelRecord + Expense + MileageRecord и создание Auto + AutoOwnership. Авторство определяется из сессии.

## Предварительная стратегия БД

- PK, FK, unique VIN, уникальная связь FuelRecord–Expense, уникальные пары источников MileageRecord.
- Индексы по `autoId`, `ownershipId`, датам событий/расходов/заправок, `userId`, статусам заявок; под реальные запросы.
- Проверки согласованности brandId/modelId, autoId/ownershipId, eventId/eventItemId и неотрицательных/положительных величин.
- В первом релизе уникальность активного периода владения, в том числе созданного со слов пользователя, обеспечивается транзакцией и ограничением БД. Для публичной платформы предусмотрено ограничение на один активный подтверждённый период.
- Миграции Drizzle Kit генерируются, проверяются и применяются контролируемо. Не использовать автоматическое изменение production-схемы без проверки.
- Справочники марок/моделей и категорий — seed. Достижения не seed'ить сейчас.

## Docker и окружение

Локально: Next.js dev-сервер на Mac (или контейнер), PostgreSQL в Compose, объектное хранилище при реализации файлов. Production: образ Next.js, PostgreSQL и хранилище как отдельные сервисы; persistent volumes, закрытая внутренняя сеть БД, HTTPS через reverse proxy, health checks, резервные копии. Не публиковать PostgreSQL в интернет.

Письма подтверждения адреса и восстановления пароля отправляет сервер приложения по SMTP. Локально используем Mailpit в Docker Compose, в production — [SaM oTPravil](https://samotpravil.ru/smtp-basic). Начинаем с бесплатного тарифа на прогнозируемый объём до 1 000 отправок в месяц. Перед запуском подтверждаем домен отправителя через DNS и проверяем доставку обоих писем. SMTP-доступы хранятся в серверном окружении.

Переменные окружения (предварительно): `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, настройки почтового провайдера. Секреты не коммитить; `.env.example` содержит только шаблоны. Конкретные переменные сверить с конфигурацией библиотек при реализации.

## Тестирование и качество

Unit: чистые функции топлива, денег, пробега, даты, валидация. Integration: транзакции и права доступа на реальной тестовой PostgreSQL, миграции, связанная синхронизация. E2E: регистрация, гараж, событие, топливо, расходы, приватность. Проверять lint, TypeScript, тесты и production build в CI. Логи с request ID и без секретов; мониторинг ошибок и восстановление резервной копии перед запуском. Окончательный выбор тестовых инструментов и CI не утверждён.
