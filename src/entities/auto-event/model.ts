export const eventCategories = {
  maintenance: 'ТО',
  repair: 'Ремонт',
  tuning: 'Тюнинг',
  improvement: 'Улучшения',
  tires: 'Колёса',
  detailing: 'Детейлинг',
  diagnostics: 'Диагностика',
  bodywork: 'Кузовные работы',
  accident_damage: 'ДТП и повреждения',
  travel: 'Путешествия',
  photoshoot: 'Фотосессии',
  milestone: 'Важные события',
  documents: 'Документы',
  other: 'Прочее',
} as const;

export const executionTypes = {
  unspecified: 'Не указан',
  self: 'Самостоятельно',
  service: 'Автосервис',
  dealer: 'Дилер',
} as const;

export const eventItemTypes = { work: 'Работа', part: 'Запчасть', material: 'Материал' } as const;

export type EventCategoryId = keyof typeof eventCategories;
export type ExecutionType = keyof typeof executionTypes;
export type EventItemType = keyof typeof eventItemTypes;
