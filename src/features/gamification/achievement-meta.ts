import {
  Calendar,
  CarFront,
  Coins,
  Flame,
  Fuel,
  Gauge,
  Package,
  Sparkles,
  Star,
  Trophy,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

import { statisticsUrl } from '@/entities/analytics';
import { autoUrl } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { expensesUrl } from '@/entities/expense';
import { fuelUrl } from '@/entities/fuel';
import type { AchievementItemDto, AchievementTier } from '@/entities/gamification';

export type AchievementTone = 'blue' | 'green' | 'amber' | 'indigo' | 'violet';

export type AchievementAction = {
  label: string;
  href: (autoId: string, ownershipId: string) => string;
};

export type AchievementPresentation = {
  groupLabel: string;
  groupOrder: number;
  icon: LucideIcon;
  tone: AchievementTone;
  action?: AchievementAction;
};

export const tierShortLabels: Record<AchievementTier, string> = {
  bronze: 'Бр',
  silver: 'Сер',
  gold: 'Зол',
  platinum: 'Пл',
  diamond: 'Брл',
};

const fuelAction: AchievementAction = {
  label: 'Добавить заправку',
  href: (autoId, ownershipId) => fuelUrl(autoId, ownershipId, { new: '1' }),
};

const eventAction: AchievementAction = {
  label: 'Добавить событие',
  href: (autoId, ownershipId) => eventUrl(autoId, ownershipId, '/new'),
};

const expenseAction: AchievementAction = {
  label: 'Добавить расход',
  href: (autoId, ownershipId) => expensesUrl(autoId, ownershipId, { new: '1' }),
};

const mileageAction: AchievementAction = {
  label: 'Статистика пробега',
  href: (autoId, ownershipId) => statisticsUrl(autoId, ownershipId, { tab: 'mileage' }),
};

const settingsAction: AchievementAction = {
  label: 'Заполнить в настройках авто',
  href: (autoId, ownershipId) => autoUrl(autoId, ownershipId, '/settings'),
};

const journalAction: AchievementAction = {
  label: 'Открыть журнал',
  href: (autoId, ownershipId) => eventUrl(autoId, ownershipId),
};

const garageAction: AchievementAction = {
  label: 'Открыть гараж',
  href: () => '/garage?list=1',
};

const codeMeta: Record<string, AchievementPresentation> = {
  // Auto — Первые шаги и профиль
  auto_registered: { groupLabel: 'Первые шаги и профиль', groupOrder: 1, icon: CarFront, tone: 'blue', action: settingsAction },
  auto_in_details: { groupLabel: 'Первые шаги и профиль', groupOrder: 1, icon: CarFront, tone: 'indigo', action: settingsAction },
  all_four_sources: { groupLabel: 'Первые шаги и профиль', groupOrder: 1, icon: Sparkles, tone: 'green', action: journalAction },
  first_event: { groupLabel: 'Первые шаги и профиль', groupOrder: 1, icon: Wrench, tone: 'blue', action: eventAction },
  first_fuel: { groupLabel: 'Первые шаги и профиль', groupOrder: 1, icon: Fuel, tone: 'green', action: fuelAction },
  first_manual_expense: { groupLabel: 'Первые шаги и профиль', groupOrder: 1, icon: Coins, tone: 'amber', action: expenseAction },
  first_maintenance: { groupLabel: 'Сервис и детали', groupOrder: 4, icon: Wrench, tone: 'blue', action: eventAction },
  first_self_service: { groupLabel: 'Сервис и детали', groupOrder: 4, icon: Wrench, tone: 'indigo', action: eventAction },
  first_detailed_event: { groupLabel: 'Сервис и детали', groupOrder: 4, icon: Package, tone: 'violet', action: eventAction },
  first_fuel_calculation: { groupLabel: 'Топливо и пробег', groupOrder: 3, icon: Fuel, tone: 'green', action: fuelAction },
  first_cost_per_km: { groupLabel: 'Финансы', groupOrder: 5, icon: Coins, tone: 'amber', action: expenseAction },

  // Auto — Регулярность и стаж
  history_keeper: { groupLabel: 'Регулярность и стаж', groupOrder: 2, icon: Calendar, tone: 'blue', action: journalAction },
  consistency: { groupLabel: 'Регулярность и стаж', groupOrder: 2, icon: Flame, tone: 'amber', action: eventAction },
  active_auto: { groupLabel: 'Регулярность и стаж', groupOrder: 2, icon: Sparkles, tone: 'indigo', action: journalAction },

  // Auto — Топливо и пробег
  fuel_diary: { groupLabel: 'Топливо и пробег', groupOrder: 3, icon: Fuel, tone: 'green', action: fuelAction },
  odometer_control: { groupLabel: 'Топливо и пробег', groupOrder: 3, icon: Gauge, tone: 'indigo', action: mileageAction },

  // Auto — Сервис и детали
  chronicler: { groupLabel: 'Сервис и детали', groupOrder: 4, icon: Wrench, tone: 'blue', action: eventAction },
  service_chronicle: { groupLabel: 'Сервис и детали', groupOrder: 4, icon: Wrench, tone: 'blue', action: eventAction },
  detail_master: { groupLabel: 'Сервис и детали', groupOrder: 4, icon: Package, tone: 'violet', action: eventAction },
  diverse_history: { groupLabel: 'Сервис и детали', groupOrder: 4, icon: Sparkles, tone: 'violet', action: eventAction },

  // Auto — Финансы
  financial_control: { groupLabel: 'Финансы', groupOrder: 5, icon: Coins, tone: 'amber', action: expenseAction },

  // Auto — Годовые
  auto_year_6m: { groupLabel: 'Годовые награды', groupOrder: 6, icon: Star, tone: 'violet', action: journalAction },
  auto_year_9m: { groupLabel: 'Годовые награды', groupOrder: 6, icon: Star, tone: 'violet', action: journalAction },
  auto_year_12m: { groupLabel: 'Годовые награды', groupOrder: 6, icon: Star, tone: 'violet', action: journalAction },

  // User — Гараж владельца
  user_first_auto: { groupLabel: 'Гараж владельца', groupOrder: 1, icon: CarFront, tone: 'blue', action: garageAction },
  user_first_record: { groupLabel: 'Гараж владельца', groupOrder: 1, icon: Sparkles, tone: 'green', action: journalAction },
  user_all_four_sources: { groupLabel: 'Гараж владельца', groupOrder: 1, icon: Sparkles, tone: 'indigo', action: journalAction },
  user_two_autos: { groupLabel: 'Гараж владельца', groupOrder: 1, icon: CarFront, tone: 'blue', action: garageAction },
  user_three_autos: { groupLabel: 'Гараж владельца', groupOrder: 1, icon: CarFront, tone: 'violet', action: garageAction },
  user_service_10d: { groupLabel: 'Гараж владельца', groupOrder: 1, icon: Wrench, tone: 'blue', action: eventAction },

  // User — Стаж на платформе
  user_active_1m: { groupLabel: 'Стаж на платформе', groupOrder: 2, icon: Calendar, tone: 'blue', action: journalAction },
  user_active_3m: { groupLabel: 'Стаж на платформе', groupOrder: 2, icon: Calendar, tone: 'blue', action: journalAction },
  user_active_6m: { groupLabel: 'Стаж на платформе', groupOrder: 2, icon: Calendar, tone: 'indigo', action: journalAction },
  user_active_12m: { groupLabel: 'Стаж на платформе', groupOrder: 2, icon: Trophy, tone: 'amber', action: journalAction },
  user_active_24m: { groupLabel: 'Стаж на платформе', groupOrder: 2, icon: Trophy, tone: 'amber', action: journalAction },
  user_active_60m: { groupLabel: 'Стаж на платформе', groupOrder: 2, icon: Trophy, tone: 'violet', action: journalAction },
  user_active_100d: { groupLabel: 'Стаж на платформе', groupOrder: 2, icon: Flame, tone: 'amber', action: journalAction },
  user_active_365d: { groupLabel: 'Стаж на платформе', groupOrder: 2, icon: Flame, tone: 'violet', action: journalAction },
  user_long_term_auto: { groupLabel: 'Стаж на платформе', groupOrder: 2, icon: Calendar, tone: 'green', action: journalAction },

  // User — Годовые
  user_year_6m: { groupLabel: 'Годовые награды', groupOrder: 3, icon: Star, tone: 'violet', action: journalAction },
  user_year_9m: { groupLabel: 'Годовые награды', groupOrder: 3, icon: Star, tone: 'violet', action: journalAction },
  user_year_12m: { groupLabel: 'Годовые награды', groupOrder: 3, icon: Star, tone: 'violet', action: journalAction },
};

export function getAchievementPresentation(item: AchievementItemDto): AchievementPresentation {
  if (item.code in codeMeta) return codeMeta[item.code];
  if (item.kind === 'periodic') {
    return { groupLabel: 'Годовые награды', groupOrder: 6, icon: Star, tone: 'violet', action: journalAction };
  }
  return { groupLabel: 'Достижения', groupOrder: 9, icon: Trophy, tone: 'blue', action: journalAction };
}
