# 10. Структура слоёв frontend

Документ фиксирует фактическую организацию FSD-слоёв проекта после рефакторинга структуры (декабрь 2026). Предварительная структура описана в `07-architecture.md`; здесь — то, что реально действует в коде. Правила импортов и соглашения дублируют `AGENTS.md`; при расхождении `AGENTS.md` и этот документ уточняются вместе.

## Слои и назначение

| Слой | Путь | Назначение |
|---|---|---|
| app | `src/app/` | Маршруты, layouts, metadata, Route Handlers. Guard маршрута (проверка сессии, `redirect`) — здесь, не в views |
| views | `src/views/` | Композиция страниц: раскладка, секции, заголовки. Без собственной бизнес-логики, собирает features и shared |
| widgets | `src/widgets/` | Крупные самостоятельные блоки, общие для нескольких страниц |
| features | `src/features/` | Пользовательские действия: формы, кнопки-операции, интерактивные сценарии |
| entities | `src/entities/` | Доменные модели: Zod-схемы, DTO, типы, чистые функции домена |
| shared | `src/shared/` | Переиспользуемые независимые инструменты: UI-кит, lib |
| server | `src/server/` | Серверная область (не FSD-слой): БД, auth, бизнес-операции, права. Промаркирован `import 'server-only'` |

## Правила импортов

- Направление — только вниз: `app → views → widgets → features → entities → shared`.
- `server/` стоит особняком: его импортируют только `app/` (страницы, layouts, route handlers). Views, widgets, features, entities, shared не импортируют `server/` ни в runtime, ни для типов — DTO и типы домена живут в entities.
- Server в обратную сторону импортирует только entities и shared (схемы, DTO, чистые функции) — не features/views/widgets.
- Слайсы одного слоя напрямую не связаны. Композиция — на слой выше (features собираются в views, views в app). Примеры допустимой композиции на уровне view: `views/profile/account-screen` собирает `features/auth` + `features/profile`, а клиентские композиторы `*-editor-form.tsx` в `views/garage`, `views/auto-history`, `views/fuel` и `views/expenses` связывают формы с `features/attachments`.
- Импорт только через публичный API слайса (`index.ts`), не из внутренностей. Внутри слайса — относительные импорты.
- `shared` не знает о бизнес-слайсах.

## Клиентские и серверные границы

- Server Components — по умолчанию. `'use client'` только на границе интерактивного поддерева: формы (features), навигация с `usePathname` (widgets), контролы shared/ui.
- Если в слайсе есть клиентские экспорты, которым нельзя попасть в серверный контекст ошибки маршрута (например, компонент для `error.tsx`), он выносится в отдельный barrel `index.client.ts` (пример: `views/garage/index.client.ts` с `GarageLoadError`). Основной `index.ts`/`index.tsx` остаётся серверно-совместимым.
- Страницы app получают данные напрямую через защищённые серверные сервисы (`server/garage/*`), без HTTP к собственным `/api/*`. Клиентские формы работают через fetch в Route Handlers.

## Текущее дерево

```text
src/
  app/
    (public)/            # login, register, forgot/reset-password, verify-email
    (protected)/         # layout.tsx с guard; garage, profile, admin
    reports/             # публичный отчёт /reports/[code] (noindex)
    api/                 # тонкие Route Handlers → server/*/http
    layout.tsx
  views/
    auth/                # публичные auth-экраны и главная (композиция AuthForm + PlateSearch)
    garage/              # список, обзор, настройки и достижения автомобиля
    auto-history/        # единый журнал, запись события и история одометра
    statistics/          # вкладки, показатели, графики и истории статистики
    expenses/, fuel/     # детали отдельных записей и композиция форм
    profile/             # ProfileScreen, AccountScreen (композиция features/profile + features/auth)
    report/              # ReportScreen (Server Component, композиция features/public-report)
    admin/               # CatalogManager (композиция features/catalog)
  widgets/
    private-shell/       # шапка по умолчанию, нижняя навигация, меню добавления, RefreshSession
    history-navigation/  # контекст владения и пагинация
    expense-breakdown/   # диаграмма расходов в статистике и на экране расходов
  features/
    attachments/         # AttachmentList, AvatarUpload, StagedCoverField, StagedAttachmentsField, ImageCropModal
    auth/                # AuthForm, SignOut
    auto/                # AutoForms, FinishForm, PrimaryButton, копирование VIN
    expenses/, fuel/     # формы и действия для расходов и заправок
    auto-history/        # формы событий и одометра, подтверждение удаления
    gamification/        # спидометр, шторка баллов, таблица рейтинга, карточка участника, достижения
    public-search/       # PlateSearch — поиск по гос. номеру и предпросмотр на главной
    public-report/       # UnlockReportButton, PrintReportButton, ReportMileageHistory, ReportOwnerHistory, ReportPhotoGallery
    profile/             # ProfileNameForm, SessionSettings
    catalog/             # CatalogForm (админка справочника)
  entities/
    attachment/          # типы, квоты, URL-генераторы, Zod-схемы crop/DTO/фильтров, @x/report
    auto/                # VIN/гос. номер, схемы create/edit/finish, каталог, OwnedAuto, @x/report
    auto-event/          # model.ts, схемы и DTO событий, единого журнала и ревизий, @x/report
    analytics/           # периоды, фильтры и DTO аналитики и статистики
    expense/, fuel/      # категории, схемы, DTO, @x-адаптеры и чистый расчёт топливных показателей
    gamification/        # уровни, достижения, квартальные сезоны и схемы рейтинга
    mileage/             # схемы, DTO и @x-адаптеры показаний одометра
    profile/             # editProfileSchema, ProfileDto
    report/              # схемы поиска/отчёта, maskVin, DTO снимка с разбивкой по владельцам
    session/             # auth-схемы (sign-up/sign-in/reset/change), AuthDto, AuthSessionDto
  shared/
    ui/
      form-field/        # Field, Submit — общий кит полей формы
      date-picker/       # контрол даты
      screen-header/     # шапка экрана с правым слотом действия
      modal/             # доступный диалог и нижняя панель
      page-loader/       # индикатор загрузки
    lib/
      calendar-date/     # календарная дата YYYY-MM-DD (zod-схема, форматирование)
      json-request/      # fetch-обёртки sendJson/sendForm + RequestError
      form-errors/       # applyRequestError для RHF
      local-href/        # безопасная нормализация локальных returnTo-ссылок
      ruble-amount/      # валидация суммы и форматирование рублей
  server/
    attachments/         # S3 (RustFS), обработка изображений (sharp), общий стриминг файлов, лимитер, сервис и http-handlers
    auth/                # Better Auth, сессии, клиентский IP, ответы, email
    garage/              # доступ (garageActor), autos, catalog, profile, http-handlers
    gamification/        # evaluator, queries, квартальные сезоны, карточка участника и http-handlers
    events/              # CRUD событий, ревизии и серверная агрегация единого журнала
    analytics/           # агрегаты для API и экрана статистики
    expenses/            # ручные расходы и синхронизация стоимости работ
    fuel/                # история и мутации заправок
    mileage/             # история, проверка последовательности и синхронизация показаний
    reports/             # публичный поиск, сборка снимков по владельцам, HMAC-токены обложки, entitlements, rate limit, http-handlers
    db/                  # подключение, drizzle-схема
```

## Соглашения внутри слоёв

- **Формы.** React Hook Form + `zodResolver`, единые `defaultValues`, `Controller` для управляемых контролов. Submit-обработчики — отдельные именованные функции, переданные через `handleSubmit(onSubmit)`; inline-функции только для простых действий. Общие поля — через `shared/ui/form-field`, отображение серверных ошибок — через `shared/lib/form-errors`. Навигационные GET-фильтры остаются в представлении экрана, схемы параметров — в entities, проверка — на маршруте.
- **Типы пропсов.** Объёмные типы пропсов объявляются отдельно от сигнатуры компонента (`type XProps = {...}`).
- **Стили.** CSS Modules рядом с компонентом/слайсом, классы на дизайн-токенах из `globals.css`. Стили форм живут в feature-слайсах, стили композиции — в views. Дублирование базовых блоков (`.panel`, `.primary`) между модулями осознанно: слайсы независимы.
- **Схемы валидации.** Нужны и клиенту, и серверу — поэтому в entities, без ORM и секретов. Серверная валидация повторяет клиентскую теми же схемами.
- **DTO.** Типы ответов сервера объявляются в entities явно (например, `OwnedAuto`, `ProfileDto`), а не выводятся из серверных функций — так views не зависят от серверной области.
- **Имена.** Компоненты/типы — PascalCase; файлы и папки слайсов — kebab-case; термин домена — `Auto`.

## Чего в слоях быть не должно

- В `features/` — схем и типов без UI (это entities), экранной композиции (это views).
- В `views/` — guard-логики, запросов сессии, работы с серверными сервисами.
- В `entities/` и `shared/` — импортов ORM, auth, секретов, server-only кода.
- Навигация после мутаций внутри кабинета — `router.replace()` + `router.refresh()`; `window.location.replace()` только для login/logout/завершения сеанса (намеренный полный перезапуск).
