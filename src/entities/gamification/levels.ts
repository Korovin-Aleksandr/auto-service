export type AchievementScope = 'auto' | 'user';

export type LevelInfo = {
  level: number;
  title: string;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressXp: number;
  requiredForNext: number;
  progressPercent: number;
};

const earlyThresholds = [0, 50, 125, 225, 350] as const;

export function requiredXpForLevel(level: number): number {
  if (!Number.isInteger(level) || level <= 1) return 0;
  if (level <= 5) return earlyThresholds[level - 1];
  if (level <= 15) return 350 + (level - 5) * 150;
  if (level <= 25) return 1850 + (level - 15) * 225;
  if (level <= 40) return 4100 + (level - 25) * 350;
  if (level <= 50) return 9350 + (level - 40) * 500;
  return 14350 + (level - 50) * 600;
}

export function levelTitle(level: number, scope: AchievementScope): string {
  if (scope === 'auto') {
    if (level <= 4) return 'Начало истории';
    if (level <= 9) return 'Верный спутник';
    if (level <= 14) return 'Проверенный временем';
    if (level <= 19) return 'Хранитель истории';
    if (level <= 29) return 'Легенда дорог';
    if (level <= 39) return 'Автомобиль с наследием';
    if (level <= 49) return 'Достояние дорог';
    return 'Бессмертная легенда';
  }
  if (level <= 4) return 'Новичок';
  if (level <= 9) return 'Автолюбитель';
  if (level <= 14) return 'Автоэнтузиаст';
  if (level <= 19) return 'Опытный автомобилист';
  if (level <= 29) return 'Мастер гаража';
  if (level <= 39) return 'Ветеран платформы';
  if (level <= 49) return 'Грандмастер';
  return 'Легенда платформы';
}

export function getLevelInfo(rawXp: number, scope: AchievementScope): LevelInfo {
  const totalXp = Math.max(0, Math.floor(rawXp));
  let level = 1;
  while (requiredXpForLevel(level + 1) <= totalXp) {
    level += 1;
  }
  const currentLevelXp = requiredXpForLevel(level);
  const nextLevelXp = requiredXpForLevel(level + 1);
  const requiredForNext = nextLevelXp - currentLevelXp;
  const progressXp = totalXp - currentLevelXp;
  const progressPercent = requiredForNext > 0 ? Math.min(100, Math.round((progressXp / requiredForNext) * 100)) : 100;

  return {
    level,
    title: levelTitle(level, scope),
    totalXp,
    currentLevelXp,
    nextLevelXp,
    progressXp,
    requiredForNext,
    progressPercent,
  };
}
