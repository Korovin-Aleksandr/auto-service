# 02. Сущности предметной области

Статус: предварительная логическая модель. Поля `id` — внутренние идентификаторы (для доменных сущностей предлагается UUID; идентификаторы Better Auth определяются его схемой). `?` обозначает необязательное поле. Для изменяемых сущностей предусматриваются `createdAt`, `updatedAt`, если не указано иначе. Справочники могут быть статическими или таблицами; окончательная физическая схема будет отдельным этапом. Все ссылки на пользователя совместимы с типом ID Better Auth.

## 1. Авторизация и профиль

| Сущность | Поля и назначение |
|---|---|
| User | `id`, `name`, `email`, `emailVerified`, `image?`, `role`, `frozenAt?`, `frozenReason?`, `createdAt`, `updatedAt`. Пользователь, глобальная роль (`user`/`admin`) и статус заморозки аккаунта (блокировка входа с причиной). |
| Session | Сессия Better Auth: идентификатор, пользователь, токен, срок действия, служебные поля. |
| Account | Учётная запись провайдера Better Auth, связь с пользователем, данные авторизации, включая защищённое представление пароля для входа по паролю. |
| Verification | Временные данные подтверждения почты и восстановления доступа, срок действия. |

Точная схема Session/Account/Verification генерируется под выбранную конфигурацию Better Auth, а не проектируется вручную.

## 2. Автомобиль и владение

### Auto — автомобиль (`autos`)

| Поле | Назначение |
|---|---|
| id | Внутренний идентификатор |
| vin | Нормализованный уникальный VIN |
| brandId, modelId | Марка и модель |
| generation? | Поколение |
| productionYear? | Год выпуска |
| engineCode?, engineVolume?, horsepower? | Двигатель, объём, мощность |
| fuelType | Бензин (`gasoline`) или дизель (`diesel`). Обязателен при добавлении автомобиля. Ранее сохранённая марка бензина распознаётся как бензин |
| transmission?, driveType?, bodyType?, color? | Характеристики |
| createdAt, updatedAt | Служебные даты |

Не содержит `userId`. Текущий одометр определяется по доступной актуальной записи `MileageRecord`. VIN не является доказательством владения. Поддержка автомобилей без стандартного VIN пока не утверждена.

### AutoBrand, AutoModel

- `AutoBrand`: `id`, `name`, `slug`, `logo?`, `country?`. Справочник марок.
- `AutoModel`: `id`, `brandId`, `name`, `slug`. Справочник моделей, уникальность имени/slug в пределах марки.
- `AutoGeneration` и `AutoModification` — отложенные справочники. В первом релизе дополнительные характеристики вводятся вручную.

### AutoOwnership — период владения (`auto_ownerships`)

| Поле | Назначение |
|---|---|
| id, autoId, userId | Период, автомобиль, пользователь |
| licensePlate | Актуальный гос. номер периода владения (нормализованный верхний регистр, 12 латинских символов `ABEKMHOPCTYX`, формат `A123BC77` / `A123BC177`; уникален среди активных периодов) |
| startedAt, endedAt? | Даты начала и завершения |
| purchaseMileage?, saleMileage? | Одометр при покупке/продаже |
| purchasePrice?, salePrice? | Стоимость покупки/продажи, копейки; приватно |
| nickname?, description? | Личное имя и описание |
| status | `active` / `ended` |
| source, verificationStatus | Источник создания периода (`user_declared`) и статус подтверждения (`unverified`) |
| isPrimary | Признак основного автомобиля пользователя (не более одного активного на аккаунт) |
| coverImageId? | Ссылка на фото обложки периода (`attachments.id`, `ON DELETE SET NULL`) |
| createdAt, updatedAt | Служебные даты |

Дату начала владения `startedAt` пользователь указывает при добавлении автомобиля; самостоятельное редактирование `startedAt` после создания отключено (изменения — только через поддержку). Все записи периода владения (события, расходы, заправки, показания пробега) ведутся в границах `[startedAt, endedAt]`, а при закрытии периода `endedAt` не может быть раньше самой поздней записи этого периода.

### AutoLicensePlateHistory — история смены гос. номера (`auto_license_plate_history`)

`id`, `autoId`, `ownershipId`, `changedByUserId`, `licensePlate`, `effectiveFrom`, `effectiveTo?`, `createdAt`. Фиксирует исходный гос. номер при добавлении автомобиля и каждое его изменение внутри периода владения для отображения в отчётах. Поиск публичной истории автомобиля планируется вести только по актуальному гос. номеру (без публикации VIN).

### AutoAccessMember и AutoAccessInvite — совместное ведение автомобиля (`auto_access_members`, `auto_access_invites`)

- `auto_access_members`: `id`, `ownershipId`, `autoId`, `userId`, `status` (`active` / `revoked` / `left`), `isPrimary` (локальный основной автомобиль в гараже соавтора), `invitedByUserId`, `joinedAt`, `endedAt?`, `createdAt`, `updatedAt`. Подключает соавтора к активному периоду владения без дублирования `Auto` и `AutoOwnership`. Соавтор видит всю информацию по авто, добавляет записи (с собственным `authorId`) и может редактировать/удалять только свои записи; владелец редактирует/удаляет любые записи периода. При завершении периода владения активные соавторы и неиспользованные приглашения закрываются.
- `auto_access_invites`: `id`, `ownershipId`, `autoId`, `createdByUserId`, `tokenHash` (SHA-256 одноразового токена, срок жизни 72 ч), `expiresAt`, `usedByUserId?`, `usedAt?`, `revokedAt?`, `createdAt`. Закреплено миграцией `0011_auto_coauthors`.

При первом добавлении нового VIN создаётся активный период по заявлению пользователя. Он сразу даёт доступ к личному гаражу и ведению записей своего периода. Источник сведений фиксируется, статус подтверждения остаётся неподтверждённым. В первом релизе на автомобиль допускается один активный период, включая период, созданный по заявлению пользователя. На этапе публичной платформы действует требование об одном активном подтверждённом периоде. Повторная покупка создаёт новый период. Связь с периодом позволяет разделять записи и расходы одного пользователя при повторном владении. Правила разрешения спорных владений требуют отдельного согласования.

### OwnershipClaim — заявка на владение

`id`, `autoId`, `applicantId`, `status` (pending/approved/rejected/cancelled), `evidence?` (ссылки на приватные подтверждающие материалы), `reviewerId?`, `reviewComment?`, `reviewedAt?`, `createdAt`, `updatedAt`. Не предоставляет права владения до подтверждения. Для первоначальной регистрации VIN фиксируется источник утверждения о владении; самостоятельное добавление не означает независимую проверку. Механизм передачи/проверки — этап публичной платформы; до его готовности не разрешать захват уже зарегистрированного VIN.

## 3. Бортжурнал

### AutoEvent — событие автомобиля (`auto_events`)

| Поле | Назначение |
|---|---|
| id, autoId | Событие и автомобиль |
| ownershipId | Период владения, в рамках которого внесены данные |
| authorId | Автор создания |
| categoryId | Категория |
| title | Название |
| description? | Подробности |
| eventDate | Дата выполнения/события |
| mileage? | Одометр в момент события |
| executionType? | self / service / dealer / unspecified |
| serviceCenterName? | Название сервиса, свободный ввод |
| visibility | private по умолчанию; публичность/отчёт дополнительно проверяют разрешения |
| version | Версия записи для оптимистической блокировки |
| createdAt, updatedAt | Фактические даты создания и изменения |

Обязательные поля формы: название, категория, дата (`eventDate >= ownership.startedAt` и не позднее текущей даты). `autoId`, `ownershipId`, `authorId` определяются/проверяются сервером. Предыдущая история до начала владения хранится в БД под периодами прежних владельцев, а пользователь ведёт события и статистику строго за свой период владения. Не допускается редактирование чужих событий.

### EventCategory

`id/code`, `name`, `icon?`, `isActive` (если справочник в БД). Начальный перечень: maintenance (ТО), repair, tuning, improvement, tires, detailing, diagnostics, bodywork, accident_damage, travel, photoshoot, milestone, documents, other. Позже — технические подкатегории.

### EventItem — позиция события

`id`, `eventId`, `type` (work/part/material), `name`, `manufacturer?`, `partNumber?`, `quantity?`, `description?`, `position`, `createdAt`, `updatedAt`. Цена учитывается через `Expense`, чтобы не было двух источников финансовых сумм. Наличие позиций необязательно.

### EventRevision — история изменений

`id`, `eventId`, `revisionAuthorId` (автор изменения), `previousData` (JSONB), `newData` (JSONB), `version`, `createdAt`. Сервер создаёт ревизию при значимом изменении. Ревизии приватны; не являются бессрочным архивом персональных данных, применяются правила хранения и удаления. Изменения связанных позиций/расходов, если они относятся к публикуемой истории, также должны отражаться в аудите.

## 4. Пробег

### MileageRecord

`id`, `autoId`, `ownershipId`, `authorId`, `eventId?`, `fuelRecordId?`, `mileage`, `recordedAt`, `source` (manual/event/fuel/purchase/sale), `note?`, `version`, `createdAt`, `updatedAt`. `mileage` — показание одометра, не расстояние поездки. Для связанного источника создаётся не более одной записи показаний. При исправлении или удалении источника зависимая запись синхронизируется. Аномалии пробега не являются автоматически доказательством скрутки.

## 5. Расходы

### Expense

| Поле | Назначение |
|---|---|
| id, autoId, ownershipId, authorId | Идентификация и принадлежность |
| eventId? | Уникальная связь с событием (в первом релизе до одного расхода `workCost` на событие) |
| source | Источник расхода (`manual`, `event`, `fuel`) |
| categoryId | Категория расхода |
| title | Название |
| amount | Сумма в целых копейках, RUB |
| expenseDate | Дата расхода |
| description? | Комментарий |
| version | Версия записи для проверки конкурентных изменений |
| createdAt, updatedAt | Служебные даты |

`currency` отсутствует. Сумма события — сумма связанных расходов. Покупка/продажа автомобиля хранятся в AutoOwnership и не включаются в эксплуатационные расходы автоматически.

Связанный расход редактируется и удаляется через исходное событие или заправку. Удаление источника удаляет связанный расход в той же транзакции.

### ExpenseCategory

`id/code`, `name`, `icon?`, `isActive` (если таблица). fuel, maintenance, repair, parts, tuning, improvement, tires, detailing, insurance, tax, parking, car_wash, toll_road, fine, other.

## 6. Топливо

### FuelRecord (`fuel_records`)

| Поле | Назначение |
|---|---|
| id, autoId, ownershipId, authorId | Заправка и принадлежность |
| expenseId | Уникальная связь с расходом текущей заправки |
| fuelType | Для бензиновой заправки выбранная марка АИ-92, АИ-95, АИ-98 или АИ-100. Для дизельной заправки сервер устанавливает `diesel` |
| liters | Литры, положительное десятичное значение |
| pricePerLiter | Цена литра, целые копейки |
| distanceKm | Пройденное расстояние для расчёта этой заправки. В старых записях может отсутствовать |
| odometer? | Показание для истории пробега |
| gasStation? | Название АЗС |
| description? | Комментарий |
| refueledAt | Дата и время заправки |
| version | Версия записи для проверки конкурентных изменений |
| createdAt, updatedAt | Служебные даты |

Расход рассчитывается по литрам и расстоянию той же заправки. Стоимость километра использует её цену. Полный алгоритм описан в [05-fuel-calculation.md](05-fuel-calculation.md).

Вычисляемые поля ответа `FuelRecordDto` (не столбцы БД): `refuelingCost` (целые копейки) и `calculation: { estimatedConsumptionPer100Km, estimatedCostPerKm, estimatedCostPer100Km } | null` (`null` для старых записей без `distanceKm`). Заправка создаёт ровно один `Expense` за фактическую оплату.

## 7. Файлы

### Attachment

`id`, `uploadedBy`, `autoId?`, `ownershipId?`, `eventId?`, `fuelRecordId?`, `expenseId?`, `type`, `storageKey`, `thumbnailKey?`, `fileName`, `mimeType`, `size`, `visibility`, `createdAt`. Для автомобильного вложения `autoId` и период обязательны по правилам доступа; для аватара связь с автомобилем отсутствует. Типы: фото профиля (`user_avatar`), фото автомобиля, работ, запчастей, чек, заказ-наряд, диагностика, прочее. Оригиналы — в приватном S3-совместимом хранилище; метаданные — в БД. Обложка гаража привязана к периоду владения (`coverImageId?` у AutoOwnership), чтобы новый владелец не наследовал чужую личную фотографию. Физическая схема и ограничения закреплены миграциями `0006_attachments` и `0007_hardening_and_indexes`: вложения в `/attachments` требуют ровно одну привязку к записи (событие, заправка или расход), непривязанное фото допускается только как `auto_photo` обложки через `PATCH /cover`, одно фото на заправку, одно фото профиля на пользователя, лимит 25 МБ. Таблица `rate_limit` в `auth.ts` хранит счётчики rate-limiter Better Auth в PostgreSQL.

## 8. Публичный профиль и разрешения (этап публичной платформы)

- `AutoProfile`: `id`, `autoId`, `ownershipId`, `slug`, `coverImageId?`, `description?`, `isPublic`, `showMileage`, `showExpenses`, `showEvents`, `showAchievements` (последнее только при реализации наград), `createdAt`, `updatedAt`.
- `SharingPermission`: `id`, `userId`, `autoId`, `ownershipId`, `scope`, `purpose` (public_profile/next_owner/commercial_report), `grantedAt`, `revokedAt?`, `policyVersion`. `scope` должен позволять ограничить категории, записи и материалы; точное представление согласуется перед SQL-схемой. Разрешение на один режим не даёт разрешения на другой.
- Передача автомобиля: предлагается `OwnershipTransfer` либо защищённая одноразовая заявка/токен (выбор при проектировании): авто, инициатор, срок действия, хеш секрета, статус использования. Не хранить открытый секрет.

## 9. Публичные отчёты и задел коммерческой выдачи

| Сущность | Назначение и поля |
|---|---|
| AutoReport (`auto_reports`) | Реализовано миграциями `0012_public_reports` и `0013_public_report_hardening`: `id`, `publicCode` (`unique`), `autoId`, `licensePlateQueried`, `requestedByUserId?`, `coverAttachmentId?`, `schemaVersion` (`2`), `previewJson`, `snapshotJson`, `allowedAttachmentIds`, `accessMode` (`preview_only \| test_free \| paid`), `unlockedAt?`, `status` (`ready \| expired`), `generatedAt`, `expiresAt?`, `createdAt`. Неизменяемый снимок обезличенной истории с разбивкой по периодам владения и белым списком фото (`work_photo`, `part_photo`). |
| AdminAuditLog (`admin_audit_logs`) | Реализовано миграцией `0014_admin_panel`: `id`, `adminUserId?` (`onDelete: set null`), `adminEmail`, `action`, `targetType` (`user \| auto \| ownership \| catalog`), `targetId?`, `summary`, `details?`, `createdAt`. Журнал аудита всех критических операций владельца в `/admin`. |
| ReportPurchase (отложено) | `id`, `reportId`, `buyerId`, `amount`, `purchasedAt`, `accessExpiresAt?`, `status`. Право доступа покупателя. |
| Payment (отложено) | `id`, `purchaseId`, `provider`, `providerPaymentId`, `amount`, `status`, `createdAt`, `updatedAt`. Платёж; идемпотентность и проверка вебхуков — при реализации этапа 7. |

## 10. Отложенные сущности

- `Achievement`, `UserAchievement`, `AutoAchievement`, `AchievementProgress`, `ExperienceTransaction` — только направления расширения. Схемы, условия получения и XP не утверждены и не нужны в MVP.
- `Notification`, `ServiceCenter`, `EventVerification`, `AutoAccess`, `AutoGeneration`, `AutoModification`, `MaintenanceReminder`, `ActivityLog` — будущие направления. Минимальный аудит критических административных действий нужен до публичного запуска, даже если общий ActivityLog отложен.

## 11. Основные связи

```mermaid
erDiagram
    USER ||--o{ AUTO_OWNERSHIP : owns
    AUTO_BRAND ||--o{ AUTO_MODEL : includes
    AUTO_MODEL ||--o{ AUTO : identifies
    AUTO ||--o{ AUTO_OWNERSHIP : history
    AUTO_OWNERSHIP ||--o{ AUTO_EVENT : records
    USER ||--o{ AUTO_EVENT : authors
    AUTO_EVENT ||--o{ EVENT_ITEM : contains
    AUTO_EVENT ||--o{ EVENT_REVISION : revisions
    AUTO_EVENT o|--o{ EXPENSE : costs
    EVENT_ITEM o|--o{ EXPENSE : item_costs
    AUTO_OWNERSHIP ||--o{ EXPENSE : expenses
    AUTO_OWNERSHIP ||--o{ FUEL_RECORD : refuels
    FUEL_RECORD o|--|| EXPENSE : creates
    AUTO_OWNERSHIP ||--o{ MILEAGE_RECORD : mileage
    AUTO_EVENT o|--o{ ATTACHMENT : files
    AUTO_OWNERSHIP ||--o{ SHARING_PERMISSION : grants
    AUTO_OWNERSHIP ||--o| AUTO_PROFILE : profile
    AUTO ||--o{ OWNERSHIP_CLAIM : claims
```

Диаграмма логическая, сокращённая: прямые ссылки `autoId`, `authorId` и часть справочников опущены для читаемости. Сервер и ограничения БД обеспечивают согласованность авто, владения, источника и автора. Не следует каскадно удалять чужие данные при закрытии периода владения.
