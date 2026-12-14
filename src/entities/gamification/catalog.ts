import type { AchievementRarity, AchievementTier } from './model';

export type AutoUniqueAchievementCode =
  | 'auto_registered'
  | 'first_event'
  | 'first_fuel'
  | 'first_manual_expense'
  | 'first_manual_mileage'
  | 'all_four_sources'
  | 'auto_in_details'
  | 'first_maintenance'
  | 'first_self_service'
  | 'first_detailed_event'
  | 'first_fuel_calculation'
  | 'first_cost_per_km';

export type AutoTieredAchievementCode =
  | 'history_keeper'
  | 'consistency'
  | 'chronicler'
  | 'fuel_diary'
  | 'financial_control'
  | 'odometer_control'
  | 'service_chronicle'
  | 'detail_master'
  | 'diverse_history'
  | 'active_auto';

export type AutoPeriodicAchievementCode =
  | 'auto_year_6m'
  | 'auto_year_9m'
  | 'auto_year_12m';

export type AutoAchievementCode =
  | AutoUniqueAchievementCode
  | AutoTieredAchievementCode
  | AutoPeriodicAchievementCode;

export type UserUniqueAchievementCode =
  | 'user_first_auto'
  | 'user_first_record'
  | 'user_all_four_sources'
  | 'user_two_autos'
  | 'user_three_autos'
  | 'user_active_1m'
  | 'user_active_3m'
  | 'user_active_6m'
  | 'user_active_12m'
  | 'user_active_24m'
  | 'user_active_60m'
  | 'user_active_100d'
  | 'user_active_365d'
  | 'user_service_10d'
  | 'user_long_term_auto';

export type UserPeriodicAchievementCode =
  | 'user_year_6m'
  | 'user_year_9m'
  | 'user_year_12m';

export type UserAchievementCode =
  | UserUniqueAchievementCode
  | UserPeriodicAchievementCode;

export type UniqueAchievementDef<Code extends string> = {
  code: Code;
  title: string;
  description: string;
  xp: number;
  rarity: AchievementRarity;
  target: number;
  unitLabel: string;
};

export type TierDef = {
  tier: AchievementTier;
  target: number;
  xp: number;
};

export type TieredAchievementDef<Code extends string> = {
  code: Code;
  title: string;
  description: string;
  unitLabel: string;
  tiers: readonly TierDef[];
};

export type PeriodicAchievementDef<Code extends string> = {
  code: Code;
  title: string;
  description: string;
  xp: number;
  rarity: AchievementRarity;
  targetMonths: number;
  unitLabel: string;
};

export const autoUniqueAchievements: readonly UniqueAchievementDef<AutoUniqueAchievementCode>[] = [
  {
    code: 'auto_registered',
    title: 'Цифровая личность',
    description: 'Регистрация автомобиля в гараже.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'авто',
  },
  {
    code: 'first_event',
    title: 'Первая страница',
    description: 'Первое событие в бортжурнале.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'событие',
  },
  {
    code: 'first_fuel',
    title: 'Первая заправка',
    description: 'Первая запись о топливе.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'заправка',
  },
  {
    code: 'first_manual_expense',
    title: 'Первый расход',
    description: 'Первый самостоятельный расход.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'расход',
  },
  {
    code: 'first_manual_mileage',
    title: 'Точка отсчёта',
    description: 'Первое самостоятельное показание одометра.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'показание',
  },
  {
    code: 'all_four_sources',
    title: 'Всё под контролем',
    description: 'Использованы все четыре типа самостоятельных записей.',
    xp: 75,
    rarity: 'uncommon',
    target: 4,
    unitLabel: 'типов',
  },
  {
    code: 'auto_in_details',
    title: 'Автомобиль в деталях',
    description: 'Заполнены основные характеристики (год, кузов, КПП, привод, цвет) и минимум одно техническое поле.',
    xp: 50,
    rarity: 'uncommon',
    target: 6,
    unitLabel: 'полей',
  },
  {
    code: 'first_maintenance',
    title: 'Сервисная история',
    description: 'Первое событие категории «Техническое обслуживание».',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'ТО',
  },
  {
    code: 'first_self_service',
    title: 'Своими руками',
    description: 'Первое событие со способом выполнения «Самостоятельно».',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'событие',
  },
  {
    code: 'first_detailed_event',
    title: 'В деталях',
    description: 'Первое событие с детализацией работ, запчастей или материалов.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'событие',
  },
  {
    code: 'first_fuel_calculation',
    title: 'Первые расчёты',
    description: 'Первая заправка с пройденным расстоянием для расчёта расхода.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'расчёт',
  },
  {
    code: 'first_cost_per_km',
    title: 'Цена километра',
    description: 'Доступен расчёт эксплуатационной стоимости километра (≥ 2 показания одометра с пробегом и ≥ 1 расход).',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'расчёт',
  },
];

export const autoTieredAchievements: readonly TieredAchievementDef<AutoTieredAchievementCode>[] = [
  {
    code: 'history_keeper',
    title: 'Хранитель истории',
    description: 'Вносите любые самостоятельные записи в разные календарные месяцы — каждый активный месяц приближает следующую ступень.',
    unitLabel: 'мес.',
    tiers: [
      { tier: 'bronze', target: 3, xp: 50 },
      { tier: 'silver', target: 6, xp: 100 },
      { tier: 'gold', target: 12, xp: 250 },
      { tier: 'platinum', target: 24, xp: 500 },
      { tier: 'diamond', target: 60, xp: 1000 },
    ],
  },
  {
    code: 'consistency',
    title: 'Постоянство',
    description: 'Ведите журнал без пропусков календарных месяцев — засчитывается максимальная серия месяцев подряд.',
    unitLabel: 'мес. подряд',
    tiers: [
      { tier: 'bronze', target: 3, xp: 50 },
      { tier: 'silver', target: 6, xp: 100 },
      { tier: 'gold', target: 12, xp: 250 },
      { tier: 'platinum', target: 24, xp: 500 },
      { tier: 'diamond', target: 36, xp: 1000 },
    ],
  },
  {
    code: 'chronicler',
    title: 'Летописец',
    description: 'Добавляйте события в бортжурнал в разные календарные дни (несколько событий за один день считаются как 1 день).',
    unitLabel: 'дн.',
    tiers: [
      { tier: 'bronze', target: 5, xp: 25 },
      { tier: 'silver', target: 15, xp: 50 },
      { tier: 'gold', target: 30, xp: 100 },
      { tier: 'platinum', target: 60, xp: 250 },
      { tier: 'diamond', target: 120, xp: 500 },
    ],
  },
  {
    code: 'fuel_diary',
    title: 'Топливный дневник',
    description: 'Добавляйте заправки в разные календарные дни (несколько заправок за один день считаются как 1 день).',
    unitLabel: 'дн.',
    tiers: [
      { tier: 'bronze', target: 5, xp: 25 },
      { tier: 'silver', target: 15, xp: 50 },
      { tier: 'gold', target: 30, xp: 100 },
      { tier: 'platinum', target: 60, xp: 250 },
      { tier: 'diamond', target: 120, xp: 500 },
    ],
  },
  {
    code: 'financial_control',
    title: 'Финансовый контроль',
    description: 'Фиксируйте самостоятельные расходы в разные календарные дни (связанные расходы из заправок и событий не дублируются).',
    unitLabel: 'дн.',
    tiers: [
      { tier: 'bronze', target: 5, xp: 25 },
      { tier: 'silver', target: 15, xp: 50 },
      { tier: 'gold', target: 30, xp: 100 },
      { tier: 'platinum', target: 60, xp: 250 },
      { tier: 'diamond', target: 120, xp: 500 },
    ],
  },
  {
    code: 'odometer_control',
    title: 'Одометр под контролем',
    description: 'Обновляйте пробег в разные календарные месяцы — учитываются как ручные показания, так и пробег из событий и заправок.',
    unitLabel: 'мес.',
    tiers: [
      { tier: 'bronze', target: 3, xp: 25 },
      { tier: 'silver', target: 6, xp: 50 },
      { tier: 'gold', target: 12, xp: 100 },
      { tier: 'platinum', target: 24, xp: 250 },
      { tier: 'diamond', target: 60, xp: 500 },
    ],
  },
  {
    code: 'service_chronicle',
    title: 'Сервисная летопись',
    description: 'Фиксируйте события категории «Техническое обслуживание» в разные календарные дни.',
    unitLabel: 'дн.',
    tiers: [
      { tier: 'bronze', target: 3, xp: 25 },
      { tier: 'silver', target: 6, xp: 50 },
      { tier: 'gold', target: 12, xp: 100 },
      { tier: 'platinum', target: 24, xp: 250 },
      { tier: 'diamond', target: 48, xp: 500 },
    ],
  },
  {
    code: 'detail_master',
    title: 'Мастер деталей',
    description: 'Добавляйте события с детализацией работ, запчастей или материалов в разные календарные дни.',
    unitLabel: 'дн.',
    tiers: [
      { tier: 'bronze', target: 3, xp: 25 },
      { tier: 'silver', target: 10, xp: 50 },
      { tier: 'gold', target: 20, xp: 100 },
      { tier: 'platinum', target: 40, xp: 250 },
      { tier: 'diamond', target: 80, xp: 500 },
    ],
  },
  {
    code: 'diverse_history',
    title: 'Разносторонняя история',
    description: 'Используйте разные категории событий бортжурнала (кроме «Другое») — каждая новая категория приближает ступень.',
    unitLabel: 'кат.',
    tiers: [
      { tier: 'bronze', target: 3, xp: 25 },
      { tier: 'silver', target: 5, xp: 50 },
      { tier: 'gold', target: 8, xp: 100 },
      { tier: 'platinum', target: 10, xp: 250 },
    ],
  },
  {
    code: 'active_auto',
    title: 'Активный автомобиль',
    description: 'Вносите любые самостоятельные записи (события, заправки, расходы, пробег) в разные календарные дни.',
    unitLabel: 'дн.',
    tiers: [
      { tier: 'bronze', target: 10, xp: 50 },
      { tier: 'silver', target: 30, xp: 100 },
      { tier: 'gold', target: 90, xp: 250 },
      { tier: 'platinum', target: 180, xp: 500 },
      { tier: 'diamond', target: 365, xp: 1000 },
    ],
  },
];

export const autoPeriodicAchievements: readonly PeriodicAchievementDef<AutoPeriodicAchievementCode>[] = [
  {
    code: 'auto_year_6m',
    title: 'Год под контролем',
    description: '6 активных месяцев за календарный год.',
    xp: 100,
    rarity: 'rare',
    targetMonths: 6,
    unitLabel: 'мес.',
  },
  {
    code: 'auto_year_9m',
    title: 'Год в истории',
    description: '9 активных месяцев за календарный год.',
    xp: 150,
    rarity: 'rare',
    targetMonths: 9,
    unitLabel: 'мес.',
  },
  {
    code: 'auto_year_12m',
    title: 'Без перерыва',
    description: '12 активных месяцев за календарный год.',
    xp: 250,
    rarity: 'epic',
    targetMonths: 12,
    unitLabel: 'мес.',
  },
];

export const userUniqueAchievements: readonly UniqueAchievementDef<UserUniqueAchievementCode>[] = [
  {
    code: 'user_first_auto',
    title: 'Автолюбитель',
    description: 'Добавлен первый автомобиль в гараж.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'авто',
  },
  {
    code: 'user_first_record',
    title: 'Первые шаги',
    description: 'Первая самостоятельная запись в любом автомобиле.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'запись',
  },
  {
    code: 'user_all_four_sources',
    title: 'Основательный подход',
    description: 'Использованы все четыре типа самостоятельных записей.',
    xp: 75,
    rarity: 'uncommon',
    target: 4,
    unitLabel: 'типов',
  },
  {
    code: 'user_two_autos',
    title: 'Мой гараж',
    description: 'Ведение истории двух автомобилей (минимум по 3 активных дня на каждом).',
    xp: 100,
    rarity: 'rare',
    target: 2,
    unitLabel: 'авто',
  },
  {
    code: 'user_three_autos',
    title: 'Автоэнтузиаст',
    description: 'Ведение истории трёх автомобилей (минимум по 3 активных дня на каждом).',
    xp: 150,
    rarity: 'rare',
    target: 3,
    unitLabel: 'авто',
  },
  {
    code: 'user_active_1m',
    title: 'Первый месяц',
    description: 'Первый активный месяц на платформе.',
    xp: 25,
    rarity: 'common',
    target: 1,
    unitLabel: 'мес.',
  },
  {
    code: 'user_active_3m',
    title: 'Постоянный участник',
    description: '3 уникальных активных месяца на платформе.',
    xp: 50,
    rarity: 'uncommon',
    target: 3,
    unitLabel: 'мес.',
  },
  {
    code: 'user_active_6m',
    title: 'Опытный автомобилист',
    description: '6 уникальных активных месяцев на платформе.',
    xp: 100,
    rarity: 'rare',
    target: 6,
    unitLabel: 'мес.',
  },
  {
    code: 'user_active_12m',
    title: 'Ветеран платформы',
    description: '12 уникальных активных месяцев на платформе.',
    xp: 250,
    rarity: 'epic',
    target: 12,
    unitLabel: 'мес.',
  },
  {
    code: 'user_active_24m',
    title: 'Преданный автомобилист',
    description: '24 уникальных активных месяца на платформе.',
    xp: 500,
    rarity: 'legendary',
    target: 24,
    unitLabel: 'мес.',
  },
  {
    code: 'user_active_60m',
    title: 'Легенда платформы',
    description: '60 уникальных активных месяцев на платформе.',
    xp: 1000,
    rarity: 'legendary',
    target: 60,
    unitLabel: 'мес.',
  },
  {
    code: 'user_active_100d',
    title: 'Хранитель гаража',
    description: '100 уникальных активных дней на платформе.',
    xp: 250,
    rarity: 'epic',
    target: 100,
    unitLabel: 'дн.',
  },
  {
    code: 'user_active_365d',
    title: 'Мастер гаража',
    description: '365 уникальных активных дней на платформе.',
    xp: 1000,
    rarity: 'legendary',
    target: 365,
    unitLabel: 'дн.',
  },
  {
    code: 'user_service_10d',
    title: 'Сервисная история',
    description: '10 уникальных дней внесения записей о ТО.',
    xp: 100,
    rarity: 'rare',
    target: 10,
    unitLabel: 'дн.',
  },
  {
    code: 'user_long_term_auto',
    title: 'Долгосрочный вклад',
    description: '12 активных месяцев в истории одного автомобиля.',
    xp: 250,
    rarity: 'epic',
    target: 12,
    unitLabel: 'мес.',
  },
];

export const userPeriodicAchievements: readonly PeriodicAchievementDef<UserPeriodicAchievementCode>[] = [
  {
    code: 'user_year_6m',
    title: 'Активный год',
    description: '6 активных месяцев аккаунта за календарный год.',
    xp: 100,
    rarity: 'rare',
    targetMonths: 6,
    unitLabel: 'мес.',
  },
  {
    code: 'user_year_9m',
    title: 'Уверенный ритм',
    description: '9 активных месяцев аккаунта за календарный год.',
    xp: 150,
    rarity: 'rare',
    targetMonths: 9,
    unitLabel: 'мес.',
  },
  {
    code: 'user_year_12m',
    title: 'Год без пропусков',
    description: '12 активных месяцев аккаунта за календарный год.',
    xp: 250,
    rarity: 'epic',
    targetMonths: 12,
    unitLabel: 'мес.',
  },
];

export function achievementTitleByCode(code: string): string {
  const autoUnique = autoUniqueAchievements.find((item) => item.code === code);
  if (autoUnique) return autoUnique.title;
  const autoTiered = autoTieredAchievements.find((item) => item.code === code);
  if (autoTiered) return autoTiered.title;
  const autoPeriodic = autoPeriodicAchievements.find((item) => item.code === code);
  if (autoPeriodic) return autoPeriodic.title;
  const userUnique = userUniqueAchievements.find((item) => item.code === code);
  if (userUnique) return userUnique.title;
  const userPeriodic = userPeriodicAchievements.find((item) => item.code === code);
  if (userPeriodic) return userPeriodic.title;
  return code;
}
