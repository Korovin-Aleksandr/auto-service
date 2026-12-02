# 08. Маршруты и предварительный API

Маршруты — предварительная карта, не готовая OpenAPI-спецификация. Неприватные маршруты явно обозначены. Группы Next.js `(public)` и `(protected)` не входят в URL.

## Страницы

| URL | Назначение | Этап |
|---|---|---|
| `/` | Главная продукта | CORE, публичная |
| `/login`, `/register` | Вход, регистрация | CORE, публичные |
| `/forgot-password`, `/reset-password`, `/verify-email` | Восстановление/подтверждение | CORE, публичные |
| `/garage` | Текущие и бывшие авто | CORE |
| `/garage/new` | Добавление авто | CORE |
| `/garage/[autoId]` | Карточка авто | CORE |
| `/garage/[autoId]/journal` | Бортжурнал | CORE |
| `/garage/[autoId]/journal/new` | Новое событие | CORE |
| `/garage/[autoId]/journal/[eventId]` | Детали/редактирование | CORE |
| `/garage/[autoId]/fuel` | Заправки и расход | CORE |
| `/garage/[autoId]/expenses` | Расходы | CORE |
| `/garage/[autoId]/mileage` | Одометр | CORE |
| `/garage/[autoId]/analytics` | Статистика | CORE |
| `/garage/[autoId]/gallery` | Галерея | CORE |
| `/garage/[autoId]/documents` | Документы | CORE |
| `/garage/[autoId]/settings` | Настройки авто и владения | CORE |
| `/profile`, `/profile/settings` | Личный профиль и настройки | CORE |
| `/admin` | Администрирование | CORE, только admin |
| `/car/[slug]` | Публичный профиль | PUBLIC, публичная |
| `/vin-search` | Поиск доступной истории | PUBLIC, публичная |
| `/garage/[autoId]/achievements`, `/profile/achievements` | Достижения | LATER |
| `/reports` | Купленные отчёты | LATER |

Старый адрес `/dashboard` перенаправляет на `/garage`.

Формы заправок, расходов и пробега — модальные окна или мобильные полноэкранные формы на соответствующих страницах. UI должен одинаково удобно работать со смартфона и компьютера. Список маршрутов не фиксирует окончательный дизайн.

## API — операции Route Handlers

Все пути ниже имеют префикс `/api`. Чтение из Server Components может вызывать тот же сервис непосредственно. Набор HTTP-операций уточняется при подготовке API-спецификации.

| Метод и путь | Назначение |
|---|---|
| GET/POST `/auth/[...all]` | Better Auth |
| GET/PATCH `/profile` | Профиль |
| DELETE `/profile` | Запрос удаления аккаунта |
| GET `/catalog/brands` | Марки |
| GET `/catalog/models?brandId=...` | Модели |
| GET/POST `/autos` | Гараж, создание авто |
| GET/PATCH `/autos/[autoId]` | Данные авто |
| GET `/autos/[autoId]/ownerships` | Доступные периоды |
| POST `/autos/[autoId]/ownerships/[ownershipId]/finish` | Завершение владения |
| GET/POST `/autos/[autoId]/events` | Список, создание событий |
| GET/PATCH/DELETE `/autos/[autoId]/events/[eventId]` | Детали, изменение, удаление |
| GET/POST `/autos/[autoId]/mileage` | История и ручной одометр |
| PATCH/DELETE `/autos/[autoId]/mileage/[recordId]` | Исправление ручных показаний |
| GET/POST `/autos/[autoId]/expenses` | История, ручные расходы |
| PATCH/DELETE `/autos/[autoId]/expenses/[expenseId]` | Изменение ручного расхода |
| GET/POST `/autos/[autoId]/fuel` | История, заправка |
| PATCH/DELETE `/autos/[autoId]/fuel/[fuelRecordId]` | Изменение/удаление с пересчётом |
| GET `/autos/[autoId]/analytics` | Агрегаты |
| GET/POST `/autos/[autoId]/attachments` | Метаданные/загрузка |
| GET/DELETE `/autos/[autoId]/attachments/[attachmentId]` | Разрешённый доступ/удаление |
| GET/PATCH `/admin/catalog/...` | Управление справочниками |
| GET/PATCH `/admin/users/...` | Админ-операции с минимальными данными |
| POST `/autos/[autoId]/ownership-claims` | PUBLIC: заявка |
| POST `/autos/[autoId]/ownership-transfers` | PUBLIC: код передачи |
| POST `/ownership-transfers/accept` | PUBLIC: принятие |
| GET/PATCH `/autos/[autoId]/public-profile` | PUBLIC: настройки |
| GET/POST `/autos/[autoId]/sharing-permissions` | PUBLIC: разрешения |
| POST `/autos/[autoId]/sharing-permissions/[permissionId]/revoke` | PUBLIC: отзыв |
| GET `/public/cars/[slug]` | PUBLIC: безопасный DTO |
| POST `/vin-search` | PUBLIC: резюме доступной истории |

DTO для передачи владения, файлов и платежей, а также OpenAPI-спецификация будут подготовлены на следующих этапах. Для истории предусмотреть пагинацию, сортировку и фильтры по периоду/категории. При наличии нескольких периодов запрос должен однозначно задавать разрешённый период; по умолчанию — текущий.

## Контракт авторизации первого этапа

Авторизация использует Better Auth 1.7.29 и PostgreSQL. `GET` и `POST` обслуживаются в `app/api/auth/[...all]/route.ts` официальным Next.js-обработчиком. HTTP-граница пропускает указанные ниже операции Better Auth, сохраняя проверку origin, ограничения частоты запросов, заголовки и cookie. Список и отзыв сеансов работают через собственные маршруты с минимальными DTO. Server Components и серверные операции читают сессию напрямую через `auth.api.getSession`.

| Метод и URL | Запрос приложения | Успех |
|---|---|---|
| `POST /api/auth/sign-up/email` | `{ name, email, password }` | `200 { success: true }`. Интерфейс предлагает проверить почту. Сессия ещё не создаётся. |
| `POST /api/auth/send-verification-email` | `{ email }` | `200 { success: true }` с нейтральным сообщением о повторной отправке. |
| `GET /api/auth/verify-email` | Ссылка Better Auth из письма с `token` и серверным `callbackURL=/verify-email?status=verified` | Переход на страницу результата. Параметр ошибки имеет приоритет над `status`. Пользователь входит после подтверждения. |
| `POST /api/auth/sign-in/email` | `{ email, password }` | `200 { success: true }` и установленная cookie сессии. Интерфейс открывает `/garage`. |
| `POST /api/auth/get-session` | Действующая cookie, без тела | `200 { success: true }` и обновлённая cookie, когда наступил срок продления. Без действующей сессии — `401`. |
| `POST /api/auth/sign-out` | Без тела | `200 { success: true }` и удаление cookie текущей сессии. Повторный выход допустим. |
| `POST /api/auth/request-password-reset` | `{ email }` | `200 { success: true }` с одинаковым сообщением для существующего и неизвестного адреса. |
| `GET /api/auth/reset-password/[token]` | Ссылка Better Auth из письма с серверным `callbackURL=/reset-password` | Переход на `/reset-password?token=…` либо на `/reset-password?error=INVALID_TOKEN`. |
| `POST /api/auth/reset-password` | `{ token, newPassword }` | `200 { success: true }`. Одноразовый токен погашается, все сессии пользователя отзываются. |
| `POST /api/auth/change-password` | `{ currentPassword, newPassword }`, действующая сессия | `200 { success: true }`. Остальные сессии отзываются, текущая обновляется. |
| `GET /api/profile/sessions` | Действующая свежая сессия | `200 { sessions: AuthSessionDto[] }`. Пустой результат — пустой массив. |
| `DELETE /api/profile/sessions/[sessionId]` | Действующая сессия; ID проверяется в контексте этого пользователя | `200 { success: true }`. При завершении текущей сессии удаляется её cookie. |

[Типы ответов и Zod-схемы входа](../src/features/auth/index.ts) используются клиентскими формами и серверной границей. Имена очищаются от пробелов по краям, email дополнительно приводится к нижнему регистру. Новый пароль — от 8 до 128 символов. Пароли и токены передаются без преобразований. Подтверждение пароля, если оно есть в форме, применяется только при её валидации. Поля `role`, `callbackURL`, `redirectTo` и `revokeOtherSessions` задаёт сервер там, где они нужны. Для `role` настройка Better Auth использует `input: false`, значение по умолчанию — `user`.

- `AuthSessionDto` содержит `id`, `createdAt` и `expiresAt` в ISO 8601, `userAgent` (строка или `null`) и `isCurrent`. Сервер получает токен целевой сессии по паре `id + userId` и отзывает её через Better Auth. Для чужого, истёкшего или отсутствующего ID ответ одинаковый.
- JSON-ошибка содержит `code`, пользовательское `message` и при необходимости `fieldErrors` со списком сообщений на поле. `400`: `VALIDATION_ERROR` или `INVALID_TOKEN`; `401`: `INVALID_CREDENTIALS` или `UNAUTHENTICATED`; `403`: `EMAIL_NOT_VERIFIED`, `SESSION_NOT_FRESH` или `FORBIDDEN`; `404`: `SESSION_NOT_FOUND`; `429`: `RATE_LIMITED`; `500`: `INTERNAL_ERROR`. При временном сбое обработки ссылки целевая страница получает `error=TEMPORARY_ERROR` и предлагает снова открыть ту же ссылку из письма. Регистрация, повторная отправка и восстановление используют нейтральные сообщения. Сбой SMTP фиксируется на сервере без содержимого письма или токена.
- Письмо подтверждения отправляется после регистрации и по явному повторному запросу. Включаем встроенные ограничения Better Auth: 3 запроса за 10 секунд для входа, регистрации и смены пароля, 3 за 60 секунд для запроса сброса и повторной отправки подтверждения. Сервер использует настроенный адрес приложения для ссылок из писем. Ссылки подтверждения и сброса действуют 1 час. Кабинет проверяет сессию при открытии, возврате во вкладку и взаимодействии с ней, с интервалом между успешными проверками не менее пяти минут в рамках открытого кабинета. Сессия живёт 7 дней с продлением при активности после 24 часов; для операций, требующих свежей сессии, возраст входа — до 24 часов. Сессии хранятся в PostgreSQL, cookie-кеш сессии отключён, cookie имеет `HttpOnly` и `Secure` на HTTPS в production. При сбросе пароля Drizzle-адаптер использует транзакцию для погашения токена, отзыва сессий и обновления пароля.
- В JSON-ответах приложения нет токенов сессий, даже когда стандартный ответ Better Auth содержит их. Для входа сохраняем `Set-Cookie`, для callback — перенаправление. Страницы с токеном сброса используют `Referrer-Policy: no-referrer`; токены и ссылки с ними исключаются из логов. Приватные ответы не кэшируются публично.

## Пример контракта топлива

Предлагаемый POST `/api/autos/[autoId]/fuel`:

```json
{
  "refueledAt": "2026-12-01T10:00:00+03:00",
  "fuelType": "ai95",
  "liters": "30.000",
  "pricePerLiter": 6500,
  "odometer": 100500,
  "distanceKm": null,
  "gasStation": null,
  "description": null
}
```

`pricePerLiter` — копейки; строковое представление литров — предложенный способ сохранить десятичную точность. `authorId` выводится из сессии, `ownershipId` определяется из разрешённого контекста, а не принимается без проверки. При повторном владении или историческом вводе период может быть явно выбран с серверной проверкой. Сервер возвращает сохранённую запись и вычисляемые данные предыдущего интервала; при отсутствии интервала значения null и статус причины. Пример в сокращённом виде для предыдущей заправки 40 л × 6000 коп. при 100000 км:

```json
{
  "refuelingCost": 195000,
  "interval": {
    "calculationStatus": "calculated",
    "intervalDistanceKm": 500,
    "estimatedConsumptionPer100Km": 8,
    "estimatedIntervalCost": 240000,
    "estimatedCostPerKmRub": 4.8
  }
}
```

Имена и единицы возвращаемых полей уточнить при реализации; суммы в копейках, отдельное поле `estimatedCostPerKmRub` — пример отображаемой производной величины. Не принимать от клиента вычисленный расход/стоимость как источник истины.

## Ошибки и доступ

400/422 — некорректный ввод; 401 — нет сессии; 403 либо нейтральный 404 — недостаточно прав (не раскрывать чужие объекты); 409 — конфликт VIN, владения или последовательности; 429 — лимит запросов; 500 — серверная ошибка без внутренних секретов. Предлагаемый ответ ошибки: `code`, `message`, необязательные `fieldErrors`. В мутациях транзакции, защита от дублей и проверка прав. Приватные API не кэшируются публично.

## Контракт гаража второго этапа

Страницы `/garage`, `/garage/new`, `/garage/[autoId]` и `/garage/[autoId]/settings` доступны аккаунту с подтверждённой почтой. Список делится на активные автомобили и архив. Карточка открывает активный или последний собственный период. Опциональный `ownershipId` в строке запроса выбирает конкретный собственный период. Настройки доступны во время активного владения. Профиль показывает имя, email, дату регистрации и счётчики гаража. Имя сохраняется через Better Auth. Фотографии автомобилей и аватары подключаются на этапе файлов.

| Метод и URL | Запрос | Успех |
|---|---|---|
| `GET /api/autos` | — | `{ autos }`, собственные активные и завершённые периоды с данными авто |
| `POST /api/autos` | Поля формы автомобиля и VIN | `201 { id }` |
| `GET /api/autos/[autoId]` | Опциональный `ownershipId` | `{ auto }`, данные автомобиля и выбранного периода |
| `PATCH /api/autos/[autoId]` | Изменённые поля формы автомобиля без VIN | `{ success: true }` |
| `GET /api/autos/[autoId]/ownerships` | — | `{ ownerships }`, собственные периоды указанного авто |
| `POST /api/autos/[autoId]/ownerships/[ownershipId]/finish` | `{ endedAt, saleMileage, salePrice, confirmedSaleMileage? }` | `{ success: true }`, период перемещён в архив |
| `PUT /api/autos/[autoId]/primary` | — | `{ success: true }`, выбран основной автомобиль |
| `GET /api/catalog/brands` | — | `{ brands }` |
| `GET /api/catalog/models` | `brandId` в строке запроса | `{ models }` |
| `GET /api/admin/catalog` | Роль `admin` | `{ brands, models }` |
| `POST /api/admin/catalog` | Роль `admin`, `{ kind: 'brand', name }` или `{ kind: 'model', brandId, name }` | `201 { id }` |
| `PATCH /api/admin/catalog` | Роль `admin`, `{ kind, id, name }` | `{ id }` |
| `GET /api/profile` | — | `{ name, email, image, createdAt, activeCount, archiveCount }` |
| `PATCH /api/profile` | `{ name }` | `{ success: true }` |

- [Схемы входа](../src/entities/auto/index.ts) описывают строковые поля формы, включая даты `YYYY-MM-DD` и денежные значения в рублях. Пустая строка обозначает отсутствие необязательного значения. Денежные ответы содержат целые копейки. Для начала и завершения владения календарная дата проверяется в часовом поясе Москвы.
- Для создания обязательны нормализованный VIN из 17 символов, марка, модель и дата покупки. VIN фиксируется при создании. Схема PostgreSQL гарантирует уникальность VIN, соответствие модели марке, единственный активный период для автомобиля и единственный основной период для пользователя. Авто и первый период создаются в одной транзакции. Источник первого периода — `user_declared`, статус проверки — `unverified`.
- Ошибки содержат `code`, `message` и при необходимости `fieldErrors`. Мутации проверяют `Origin`. Недоступный автомобиль или период возвращает `404`. Повторное добавление зарегистрированного VIN возвращает `409 VIN_UNAVAILABLE` без сведений об автомобиле или владельце. При настроенном `SUPPORT_EMAIL` форма показывает ссылку на поддержку.
- Перед завершением владения форма предлагает сохранить или отбросить несохранённые изменения автомобиля.
- Пробег покупки и завершения хранится в периоде владения. Для меньшего показания сервер требует `confirmedSaleMileage` с точным подтверждённым числом километров, иначе возвращает `400 LOWER_MILEAGE_CONFIRMATION_REQUIRED`. Карточка подписывает источник показания. История одометра подключается на этапе 3.
