'use client';

import { Award, Calendar, CarFront, CheckCircle2, Info, Lock, Sparkles, Trophy, User } from 'lucide-react';
import { useState } from 'react';

import {
  achievementRarityLabels,
  achievementTierLabels,
  type AchievementItemDto,
  type AchievementKind,
  type AchievementScope,
  type GamificationCollectionDto,
} from '@/entities/gamification';
import { moscowTimeZone } from '@/shared/lib/calendar-date';

import styles from './gamification-collection.module.css';

type FilterId = 'all' | 'unlocked' | 'in_progress';

const numberFormat = new Intl.NumberFormat('ru-RU');
const unlockDateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeZone: moscowTimeZone });

const kindLabels: Record<AchievementKind, string> = {
  unique: 'Уникальное',
  tiered: 'Многоступенчатое',
  periodic: 'Годовое',
};

type GamificationCollectionProps = {
  collection: GamificationCollectionDto;
  autoLabel: string;
  initialTab?: AchievementScope;
};

function isItemComplete(item: AchievementItemDto) {
  return item.unlocked && item.nextTier === null;
}

function progressRatio(item: AchievementItemDto) {
  if (item.targetValue <= 0) return 0;
  return Math.min(item.currentValue, item.targetValue) / item.targetValue;
}

function unlockedTimestamp(item: AchievementItemDto) {
  return item.unlockedAt ? Date.parse(item.unlockedAt) : 0;
}

function compareByProgress(a: AchievementItemDto, b: AchievementItemDto) {
  const aComplete = isItemComplete(a);
  const bComplete = isItemComplete(b);
  if (aComplete !== bComplete) return aComplete ? 1 : -1;
  if (aComplete && bComplete) {
    return unlockedTimestamp(b) - unlockedTimestamp(a) || a.title.localeCompare(b.title, 'ru');
  }
  const ratioDiff = progressRatio(b) - progressRatio(a);
  if (Math.abs(ratioDiff) > 1e-6) return ratioDiff;
  const remainingDiff = (a.targetValue - a.currentValue) - (b.targetValue - b.currentValue);
  if (remainingDiff !== 0) return remainingDiff;
  if (a.targetValue !== b.targetValue) return a.targetValue - b.targetValue;
  return a.title.localeCompare(b.title, 'ru');
}

function compareByUnlockedDate(a: AchievementItemDto, b: AchievementItemDto) {
  const diff = unlockedTimestamp(b) - unlockedTimestamp(a);
  if (diff !== 0) return diff;
  return b.xp - a.xp || a.title.localeCompare(b.title, 'ru');
}

function filterAndSortItems(items: readonly AchievementItemDto[], filter: FilterId) {
  if (filter === 'unlocked') {
    return items.filter((item) => item.unlocked).sort(compareByUnlockedDate);
  }
  if (filter === 'in_progress') {
    return items.filter((item) => !isItemComplete(item)).sort(compareByProgress);
  }
  return [...items].sort(compareByProgress);
}

function AchievementCard({ item }: { item: AchievementItemDto }) {
  const progressClamped = Math.min(item.currentValue, item.targetValue);
  const percent = item.targetValue > 0 ? Math.min(100, Math.round((progressClamped / item.targetValue) * 100)) : 0;
  const isComplete = isItemComplete(item);
  const remaining = Math.max(0, item.targetValue - progressClamped);

  return (
    <article className={styles.card} data-unlocked={item.unlocked || undefined} data-complete={isComplete || undefined}>
      <div className={styles.cardTop}>
        <span className={styles.cardIcon} data-unlocked={item.unlocked || undefined} aria-hidden="true">
          {item.unlocked ? <Trophy size={18} /> : <Lock size={17} />}
        </span>
        <div className={styles.cardHead}>
          <div className={styles.titleRow}>
            <h3>{item.title}</h3>
            <span className={styles.xpBadge}>+{numberFormat.format(item.xp)} XP</span>
          </div>
          <div className={styles.metaTags}>
            <span className={styles.kindTag} data-kind={item.kind}>
              {kindLabels[item.kind]}
              {item.tiers ? ` · ${item.tiers.length} ступ.` : ''}
            </span>
            {item.currentTier && (
              <span className={styles.currentTierTag}>
                Текущая ступень: {achievementTierLabels[item.currentTier]}
              </span>
            )}
          </div>
          <p className={styles.description}>{item.description}</p>
        </div>
      </div>

      {item.tiers && item.tiers.length > 0 && (
        <div className={styles.tierBox}>
          <p className={styles.tierHint}>
            <Info size={14} aria-hidden="true" />
            <span>
              Ступени открываются последовательно по мере роста счётчика; XP за каждую ступень суммируется:
            </span>
          </p>
          <ul className={styles.tiers} aria-label="Ступени достижения">
            {item.tiers.map((tier) => {
              const isNext = item.nextTier === tier.tier;
              return (
                <li
                  key={tier.tier}
                  className={styles.tierTile}
                  data-tier={tier.tier}
                  data-unlocked={tier.unlocked || undefined}
                  data-next={isNext || undefined}
                >
                  <span className={styles.tierName}>
                    {tier.unlocked && <CheckCircle2 size={12} aria-hidden="true" />}
                    {achievementTierLabels[tier.tier]}
                  </span>
                  <strong className={styles.tierTarget}>
                    {numberFormat.format(tier.target)} {item.unitLabel}
                  </strong>
                  <small className={styles.tierXp}>+{numberFormat.format(tier.xp)} XP</small>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className={styles.progressBlock}>
        <div className={styles.progressMeta}>
          <span>
            {isComplete ? (
              <span className={styles.completedLabel}>
                <CheckCircle2 size={14} aria-hidden="true" />
                Получено
                {item.unlockedAt ? ` · ${unlockDateFormat.format(new Date(item.unlockedAt))}` : ''}
              </span>
            ) : item.nextTier ? (
              <>
                До «<strong>{achievementTierLabels[item.nextTier]}</strong>»: {numberFormat.format(progressClamped)} / {numberFormat.format(item.targetValue)} {item.unitLabel}
                {remaining > 0 ? ` (осталось ${numberFormat.format(remaining)})` : ''}
              </>
            ) : (
              `${numberFormat.format(progressClamped)} / ${numberFormat.format(item.targetValue)} ${item.unitLabel} (${percent}%)`
            )}
          </span>
          <span className={styles.rarity}>{achievementRarityLabels[item.rarity]}</span>
        </div>
        <div className={styles.progressTrack} aria-hidden="true">
          <div className={styles.progressFill} style={{ width: `${percent}%` }} data-complete={isComplete || undefined} />
        </div>
      </div>

      {item.unlockedYears && item.unlockedYears.length > 0 && (
        <p className={styles.years}>
          <Calendar size={14} aria-hidden="true" />
          Получено за годы: {item.unlockedYears.join(', ')}
        </p>
      )}
    </article>
  );
}

export function GamificationCollection({ collection, autoLabel, initialTab = 'auto' }: GamificationCollectionProps) {
  const [tab, setTab] = useState<AchievementScope>(initialTab);
  const [filter, setFilter] = useState<FilterId>('all');

  const active = tab === 'auto' ? collection.auto : collection.user;
  const { level, unlockedCount, totalCount, nextUp } = active.summary;
  const visibleItems = filterAndSortItems(active.items, filter);

  const sortNote = filter === 'unlocked'
    ? 'Отсортировано по дате получения: новые выше'
    : 'Отсортировано по прогрессу: ближе к завершению — выше';

  return (
    <div className={styles.page}>
      <div className={styles.tabs} role="tablist" aria-label="Разделы достижений">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'auto'}
          className={styles.tab}
          data-active={tab === 'auto' || undefined}
          onClick={() => setTab('auto')}
        >
          <CarFront size={17} aria-hidden="true" />
          <span>Автомобиль</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'user'}
          className={styles.tab}
          data-active={tab === 'user' || undefined}
          onClick={() => setTab('user')}
        >
          <User size={17} aria-hidden="true" />
          <span>Личные</span>
        </button>
      </div>

      <section className={styles.hero} aria-label="Уровень и опыт">
        <div className={styles.heroTop}>
          <div className={styles.levelBadge}>
            <Award size={22} aria-hidden="true" />
            <strong>{level.level} LVL</strong>
          </div>
          <div className={styles.heroInfo}>
            <span className={styles.heroContext}>
              {tab === 'auto' ? autoLabel : 'Личный прогресс аккаунта'}
            </span>
            <h2>{level.title}</h2>
            <p className={styles.heroStats}>
              {numberFormat.format(level.totalXp)} XP · Получено {unlockedCount} из {totalCount}
            </p>
          </div>
        </div>

        <div className={styles.heroProgress}>
          <div className={styles.progressMeta}>
            <span>До {level.level + 1} уровня</span>
            <span>
              {numberFormat.format(level.progressXp)} / {numberFormat.format(level.requiredForNext)} XP
            </span>
          </div>
          <div className={styles.heroTrack} aria-hidden="true">
            <div className={styles.heroFill} style={{ width: `${level.progressPercent}%` }} />
          </div>
        </div>

        {nextUp && (
          <div className={styles.nextUp}>
            <Sparkles size={16} aria-hidden="true" />
            <span>
              Ближайшая награда: <strong>{nextUp.title}</strong> ({numberFormat.format(nextUp.currentValue)}/{numberFormat.format(nextUp.targetValue)} {nextUp.unitLabel} · +{nextUp.xp} XP)
            </span>
          </div>
        )}
      </section>

      <div className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label="Фильтр достижений">
          {([
            ['all', 'Все'],
            ['in_progress', 'В процессе'],
            ['unlocked', 'Получено'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={styles.filter}
              data-active={filter === id || undefined}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className={styles.sortNote}>{sortNote}</p>
      </div>

      {visibleItems.length === 0 ? (
        <section className={styles.empty}>
          <Trophy size={32} aria-hidden="true" />
          <h3>В этом фильтре пока пусто</h3>
          <p>
            {filter === 'unlocked'
              ? 'Вносите события, заправки, расходы и пробег — первые награды появятся сразу.'
              : 'Все доступные достижения в этой категории уже выполнены.'}
          </p>
        </section>
      ) : (
        <div className={styles.grid}>
          {visibleItems.map((item) => <AchievementCard key={item.code} item={item} />)}
        </div>
      )}
    </div>
  );
}
