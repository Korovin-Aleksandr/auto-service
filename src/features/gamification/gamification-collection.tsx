'use client';

import {
  Calendar,
  CarFront,
  Check,
  ChevronRight,
  Gauge,
  Info,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';

import { autoUrl } from '@/entities/auto';
import {
  achievementTierLabels,
  formatSeasonPoints,
  levelTitle,
  seasonScoreColor,
  type AchievementItemDto,
  type AchievementScope,
  type GamificationCollectionDto,
  type SeasonSummaryDto,
} from '@/entities/gamification';
import { moscowTimeZone } from '@/shared/lib/calendar-date';

import { getAchievementPresentation, tierShortLabels } from './achievement-meta';
import styles from './gamification-collection.module.css';
import { SeasonBreakdownSheet } from './season-breakdown-sheet';

type FilterId = 'all' | 'in_progress' | 'unlocked';

const numberFormat = new Intl.NumberFormat('ru-RU');
const unlockDateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeZone: moscowTimeZone });

const roadmapLevels = [
  { level: 1, shortAuto: 'Старт', shortUser: 'Новичок' },
  { level: 5, shortAuto: 'Спутник', shortUser: 'Любитель' },
  { level: 10, shortAuto: 'Проверен', shortUser: 'Энтузиаст' },
  { level: 15, shortAuto: 'Хранитель', shortUser: 'Опытный' },
  { level: 20, shortAuto: 'Легенда', shortUser: 'Мастер' },
  { level: 50, shortAuto: 'Бессм.', shortUser: 'Легенда' },
] as const;

type GamificationCollectionProps = {
  collection: GamificationCollectionDto;
  season?: SeasonSummaryDto;
  brandName?: string;
  modelName?: string;
  autoLabel: string;
  autoId: string;
  ownershipId: string;
  editable?: boolean;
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

function allFilterRank(item: AchievementItemDto) {
  if (isItemComplete(item)) return 1;
  return item.currentValue > 0 ? 0 : 2;
}

function compareByProgress(a: AchievementItemDto, b: AchievementItemDto) {
  const ratioDiff = progressRatio(b) - progressRatio(a);
  if (Math.abs(ratioDiff) > 1e-6) return ratioDiff;
  const remainingDiff = (a.targetValue - a.currentValue) - (b.targetValue - b.currentValue);
  if (remainingDiff !== 0) return remainingDiff;
  return a.title.localeCompare(b.title, 'ru');
}

function compareByUnlockedDate(a: AchievementItemDto, b: AchievementItemDto) {
  const diff = unlockedTimestamp(b) - unlockedTimestamp(a);
  if (diff !== 0) return diff;
  return b.xp - a.xp || a.title.localeCompare(b.title, 'ru');
}

function compareAll(a: AchievementItemDto, b: AchievementItemDto) {
  const rankDiff = allFilterRank(a) - allFilterRank(b);
  if (rankDiff !== 0) return rankDiff;
  if (isItemComplete(a)) return compareByUnlockedDate(a, b);
  return compareByProgress(a, b);
}

function filterAndSortItems(items: readonly AchievementItemDto[], filter: FilterId) {
  if (filter === 'unlocked') {
    return items.filter((item) => item.unlocked).sort(compareByUnlockedDate);
  }
  if (filter === 'in_progress') {
    return items.filter((item) => !isItemComplete(item)).sort(compareByProgress);
  }
  return [...items].sort(compareAll);
}

function earnedXpForItem(item: AchievementItemDto) {
  if (item.tiers && item.tiers.length > 0) {
    return item.tiers.reduce((sum, tier) => sum + (tier.unlocked ? tier.xp : 0), 0);
  }
  return item.unlocked ? item.xp : 0;
}

function totalXpForItem(item: AchievementItemDto) {
  if (item.tiers && item.tiers.length > 0) {
    return item.tiers.reduce((sum, tier) => sum + tier.xp, 0);
  }
  return item.xp;
}

function roadmapStatus(currentLevel: number, milestoneLevel: number, index: number) {
  const nextMilestone = roadmapLevels[index + 1]?.level ?? Number.POSITIVE_INFINITY;
  if (currentLevel >= nextMilestone) return 'done';
  if (currentLevel >= milestoneLevel) return 'current';
  return 'locked';
}

function AchievementCard({ item, onSelect }: { item: AchievementItemDto; onSelect: (item: AchievementItemDto) => void }) {
  const meta = getAchievementPresentation(item);
  const Icon = meta.icon;
  const progressClamped = Math.min(item.currentValue, item.targetValue);
  const percent = item.targetValue > 0 ? Math.min(100, Math.round((progressClamped / item.targetValue) * 100)) : 0;
  const complete = isItemComplete(item);
  const remaining = Math.max(0, item.targetValue - progressClamped);
  const earnedXp = earnedXpForItem(item);

  return (
    <button
      type="button"
      className={styles.card}
      data-complete={complete || undefined}
      onClick={() => onSelect(item)}
    >
      <div className={styles.cardTop}>
        <span
          className={styles.cardBadge}
          data-tone={meta.tone}
          data-tier={item.currentTier ?? undefined}
          data-complete={complete || undefined}
          aria-hidden="true"
        >
          <Icon size={20} />
          {complete && (
            <span className={styles.checkDot}>
              <Check size={10} strokeWidth={3} />
            </span>
          )}
        </span>

        <div className={styles.cardHead}>
          <div className={styles.titleRow}>
            <h3>{item.title}</h3>
            <span className={styles.xpBadge} data-complete={complete || undefined}>
              {complete ? `✓ +${numberFormat.format(earnedXp)} XP` : `+${numberFormat.format(item.xp)} XP`}
            </span>
          </div>
          <p className={styles.description}>{item.description}</p>
        </div>
      </div>

      {item.tiers && item.tiers.length > 0 && (
        <div className={styles.tierGrid} aria-label="Ступени достижения">
          {item.tiers.map((tier) => {
            const isNext = item.nextTier === tier.tier;
            return (
              <div
                key={tier.tier}
                className={styles.tierCell}
                data-unlocked={tier.unlocked || undefined}
                data-next={isNext || undefined}
              >
                <span className={styles.tierShort}>
                  {tier.unlocked ? '✓ ' : ''}
                  {tierShortLabels[tier.tier]}
                </span>
                <strong className={styles.tierTarget}>{numberFormat.format(tier.target)}</strong>
              </div>
            );
          })}
        </div>
      )}

      <div className={styles.progressBlock}>
        <div className={styles.progressMeta}>
          <span className={styles.progressStatus} data-complete={complete || undefined}>
            {complete ? (
              <>
                Получено
                {item.unlockedAt ? ` · ${unlockDateFormat.format(new Date(item.unlockedAt))}` : ''}
              </>
            ) : item.nextTier ? (
              <>
                <strong>{numberFormat.format(progressClamped)} / {numberFormat.format(item.targetValue)} {item.unitLabel}</strong>
                {remaining > 0 ? ` · осталось ${numberFormat.format(remaining)} до «${achievementTierLabels[item.nextTier]}»` : ''}
              </>
            ) : (
              <>
                <strong>{numberFormat.format(progressClamped)} / {numberFormat.format(item.targetValue)} {item.unitLabel}</strong>
                {remaining > 0 ? ` · осталось ${numberFormat.format(remaining)}` : ''}
              </>
            )}
          </span>
          <span className={styles.percent}>{percent}%</span>
        </div>
        <div className={styles.progressTrack} aria-hidden="true">
          <div
            className={styles.progressFill}
            data-tone={meta.tone}
            data-complete={complete || undefined}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </button>
  );
}

function AchievementDetailSheet({
  item,
  autoId,
  ownershipId,
  editable,
  onClose,
}: {
  item: AchievementItemDto | null;
  autoId: string;
  ownershipId: string;
  editable: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const startedOnBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item && !dialog.open) dialog.showModal();
    if (!item && dialog.open) dialog.close();
  }, [item]);

  if (!item) {
    return <dialog ref={dialogRef} className={styles.sheet} aria-hidden="true" />;
  }

  const meta = getAchievementPresentation(item);
  const Icon = meta.icon;
  const earned = earnedXpForItem(item);
  const total = totalXpForItem(item);
  const complete = isItemComplete(item);
  const actionHref = meta.action && (editable || meta.action.label === 'Открыть журнал' || meta.action.label === 'Открыть гараж')
    ? meta.action.href(autoId, ownershipId)
    : null;

  return (
    <dialog
      ref={dialogRef}
      className={styles.sheet}
      aria-labelledby={titleId}
      onClose={onClose}
      onPointerDown={(event) => {
        startedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && startedOnBackdrop.current) {
          dialogRef.current?.close();
        }
      }}
    >
      <div className={styles.sheetBody}>
        <div className={styles.sheetTop}>
          <div className={styles.sheetHero}>
            <span
              className={styles.sheetBadge}
              data-tone={meta.tone}
              data-tier={item.currentTier ?? undefined}
              data-complete={complete || undefined}
              aria-hidden="true"
            >
              <Icon size={24} />
            </span>
            <div className={styles.sheetTitleWrap}>
              <span className={styles.sheetGroup}>{meta.groupLabel}</span>
              <h2 id={titleId}>{item.title}</h2>
              <span className={styles.sheetEarned}>
                Заработано {numberFormat.format(earned)} из {numberFormat.format(total)} XP
              </span>
            </div>
          </div>
          <button type="button" className={styles.sheetClose} aria-label="Закрыть" onClick={() => dialogRef.current?.close()}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.ruleBox}>
          <span className={styles.ruleLabel}>За что даётся</span>
          <p>{item.description}</p>
        </div>

        {item.tiers && item.tiers.length > 0 ? (
          <div className={styles.tierListBlock}>
            <div className={styles.tierListHead}>
              <span>Ступени награды (XP суммируется)</span>
              <strong>Сейчас: {numberFormat.format(item.currentValue)} {item.unitLabel}</strong>
            </div>
            <ul className={styles.tierList}>
              {item.tiers.map((tier) => {
                const isNext = item.nextTier === tier.tier;
                const remaining = Math.max(0, tier.target - item.currentValue);
                const pct = tier.target > 0 ? Math.min(100, Math.round((item.currentValue / tier.target) * 100)) : 0;
                return (
                  <li
                    key={tier.tier}
                    className={styles.tierRow}
                    data-unlocked={tier.unlocked || undefined}
                    data-next={isNext || undefined}
                  >
                    <span className={styles.tierMedal} data-tier={tier.tier}>
                      {tier.unlocked ? '✓' : tierShortLabels[tier.tier]}
                    </span>
                    <div className={styles.tierRowInfo}>
                      <div className={styles.tierRowTop}>
                        <strong>{achievementTierLabels[tier.tier]} · {numberFormat.format(tier.target)} {item.unitLabel}</strong>
                        <span className={styles.tierRowXp} data-unlocked={tier.unlocked || undefined}>
                          +{numberFormat.format(tier.xp)} XP
                        </span>
                      </div>
                      <span className={styles.tierRowSub}>
                        {tier.unlocked
                          ? `Получено${tier.unlockedAt ? ` ${unlockDateFormat.format(new Date(tier.unlockedAt))}` : ''}`
                          : isNext
                            ? `Текущая цель: осталось ${numberFormat.format(remaining)} ${item.unitLabel} (${pct}%)`
                            : 'Откроется после предыдущей ступени'}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className={styles.singleProgressBox}>
            <div>
              <span className={styles.ruleLabel}>Текущий прогресс</span>
              <strong className={styles.singleProgressVal}>
                {numberFormat.format(Math.min(item.currentValue, item.targetValue))} / {numberFormat.format(item.targetValue)} {item.unitLabel}
              </strong>
              {item.unlockedAt && (
                <span className={styles.tierRowSub}>
                  Получено {unlockDateFormat.format(new Date(item.unlockedAt))}
                </span>
              )}
            </div>
            <span className={styles.xpBadge} data-complete={complete || undefined}>
              +{numberFormat.format(item.xp)} XP
            </span>
          </div>
        )}

        {item.unlockedYears && item.unlockedYears.length > 0 && (
          <p className={styles.yearsLine}>
            <Calendar size={15} aria-hidden="true" />
            Получено за годы: {item.unlockedYears.join(', ')}
          </p>
        )}

        {actionHref && meta.action && (
          <Link href={actionHref} className={styles.sheetCta} onClick={() => dialogRef.current?.close()}>
            {meta.action.label}
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
        )}
      </div>
    </dialog>
  );
}

function RulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const startedOnBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const rules = [
    {
      icon: Trophy,
      tone: 'blue',
      title: '1. XP и Уровни — навсегда',
      text: 'Опыт (XP) начисляется за открытие достижений и их ступеней. Уже выданные награды и уровень не сгорают при обычном редактировании или удалении записей.',
    },
    {
      icon: Sparkles,
      tone: 'violet',
      title: '2. Уникальные, ступенчатые и годовые награды',
      text: 'У многоступенчатых достижений есть уровни от Бронзы до Бриллианта — XP за каждую ступень складывается. Годовые награды можно получать заново каждый календарный год.',
    },
    {
      icon: ShieldCheck,
      tone: 'green',
      title: '3. Зачёт по уникальным дням и месяцам',
      text: 'Активность считается по уникальным календарным дням и месяцам внесения записей. Несколько записей одного типа за один день сохраняются в журнале, но дают 1 день прогресса.',
    },
    {
      icon: CarFront,
      tone: 'indigo',
      title: '4. Автомобиль vs Личный профиль',
      text: 'Опыт и достижения автомобиля закреплены за машиной и сохраняются в её цифровой истории. Личный опыт и награды владельца считаются по всему аккаунту и всегда остаются с вами.',
    },
    {
      icon: Gauge,
      tone: 'green',
      title: '5. Сезонный рейтинг (0–100) и фото ×1,5',
      text: 'Каждый календарный квартал (с января) автомобиль набирает сезонные баллы за регулярное ведение истории. Вложения (фото/чеки) дают коэффициент ×1,5. Участники рейтинга формируются на начало квартала при включённом флаге участия.',
    },
  ] as const;

  return (
    <dialog
      ref={dialogRef}
      className={styles.sheet}
      aria-labelledby={titleId}
      onClose={onClose}
      onPointerDown={(event) => {
        startedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && startedOnBackdrop.current) {
          dialogRef.current?.close();
        }
      }}
    >
      <div className={styles.sheetBody}>
        <div className={styles.sheetTop}>
          <h2 id={titleId} className={styles.rulesTitle}>Как работает система наград</h2>
          <button type="button" className={styles.sheetClose} aria-label="Закрыть" onClick={() => dialogRef.current?.close()}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.rulesList}>
          {rules.map(({ icon: Icon, tone, title, text }) => (
            <div key={title} className={styles.ruleCard}>
              <span className={styles.ruleIcon} data-tone={tone} aria-hidden="true">
                <Icon size={18} />
              </span>
              <div className={styles.ruleCopy}>
                <strong>{title}</strong>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </div>
        <button type="button" className={styles.sheetCta} onClick={() => dialogRef.current?.close()}>
          Понятно
        </button>
      </div>
    </dialog>
  );
}

export function GamificationCollection({
  collection,
  season,
  brandName,
  modelName,
  autoLabel,
  autoId,
  ownershipId,
  editable = true,
  initialTab = 'auto',
}: GamificationCollectionProps) {
  const [tab, setTab] = useState<AchievementScope>(initialTab);
  const [filter, setFilter] = useState<FilterId>('all');
  const [selectedItem, setSelectedItem] = useState<AchievementItemDto | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const active = tab === 'auto' ? collection.auto : collection.user;
  const { level, unlockedCount, totalCount } = active.summary;
  const visibleItems = filterAndSortItems(active.items, filter);

  const inProgressCount = active.items.filter((item) => !isItemComplete(item)).length;
  const unlockedItemsCount = active.items.filter((item) => item.unlocked).length;
  const remainingXp = Math.max(0, level.requiredForNext - level.progressXp);
  const nextRankTitle = levelTitle(level.level + 1, tab);

  const filterChips: ReadonlyArray<{ id: FilterId; label: string }> = [
    { id: 'all', label: `Все (${active.items.length})` },
    { id: 'in_progress', label: `В процессе (${inProgressCount})` },
    { id: 'unlocked', label: `Получены (${unlockedItemsCount})` },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.tabs} role="tablist" aria-label="Область прогресса">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'auto'}
          className={styles.tab}
          data-active={tab === 'auto' || undefined}
          onClick={() => setTab('auto')}
        >
          <CarFront size={16} aria-hidden="true" />
          <span>{autoLabel}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'user'}
          className={styles.tab}
          data-active={tab === 'user' || undefined}
          onClick={() => setTab('user')}
        >
          <User size={16} aria-hidden="true" />
          <span>Личный опыт</span>
        </button>
      </div>

      <section className={styles.hero} aria-label="Уровень и опыт">
        <div className={styles.heroTop}>
          <div className={styles.levelShield}>
            <strong>{level.level}</strong>
            <span>LVL</span>
          </div>
          <div className={styles.heroInfo}>
            <span className={styles.heroKicker}>
              {tab === 'auto' ? 'Звание автомобиля' : 'Личное звание'}
            </span>
            <h2>{level.title}</h2>
            <p className={styles.heroStats}>
              {numberFormat.format(level.totalXp)} XP накоплено · {unlockedCount} из {totalCount} наград
            </p>
          </div>
        </div>

        <div className={styles.heroProgress}>
          <div className={styles.heroProgressMeta}>
            <span>До {level.level + 1} уровня ({nextRankTitle})</span>
            <strong>
              {numberFormat.format(level.progressXp)} / {numberFormat.format(level.requiredForNext)} XP
            </strong>
          </div>
          <div className={styles.heroTrack} aria-hidden="true">
            <div className={styles.heroFill} style={{ width: `${level.progressPercent}%` }} />
          </div>
          <p className={styles.heroHint}>
            Осталось <strong>{numberFormat.format(remainingXp)} XP</strong> до следующего уровня
          </p>
        </div>

        <div className={styles.roadmap} aria-label="Путь званий">
          {roadmapLevels.map((step, index) => {
            const status = roadmapStatus(level.level, step.level, index);
            return (
              <div key={step.level} className={styles.roadmapStep} data-status={status}>
                <span className={styles.roadmapNode}>
                  {status === 'done' ? '✓' : step.level === 50 ? '50+' : step.level}
                </span>
                <span className={styles.roadmapLabel}>
                  {tab === 'auto' ? step.shortAuto : step.shortUser}
                </span>
              </div>
            );
          })}
        </div>

        {tab === 'auto' && season && (
          <SeasonBreakdownSheet
            season={season}
            brandName={brandName}
            modelName={modelName}
            ratingHref={autoUrl(autoId, ownershipId, '/rating')}
            triggerClassName={styles.seasonStrip}
            trigger={
              <>
                <span
                  className={styles.seasonScoreBadge}
                  style={{ color: seasonScoreColor(season.seasonScore) }}
                >
                  {season.seasonScore}
                  <small>/100</small>
                </span>
                <span className={styles.seasonStripBody}>
                  <strong>
                    Сезон {season.title}
                    {season.percentile !== null && <em> · Топ {season.percentile}%</em>}
                  </strong>
                  <small>
                    {season.statusLabel} · {formatSeasonPoints(season.rawScoreTenths)} б. · Детали
                  </small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </>
            }
          />
        )}
      </section>

      <div className={styles.filterSection}>
        <div className={styles.filterHeader}>
          <h2>Награды</h2>
          <span>Показано: {visibleItems.length}</span>
        </div>
        <div className={styles.filters} role="group" aria-label="Фильтр наград">
          {filterChips.map(({ id, label }) => (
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
      </div>

      {visibleItems.length === 0 ? (
        <section className={styles.empty}>
          <Trophy size={30} aria-hidden="true" />
          <h3>В этом фильтре пока пусто</h3>
          <p>
            {filter === 'unlocked'
              ? 'Вносите события, заправки и расходы — первые награды появятся сразу.'
              : 'Все доступные награды в этой выборке уже выполнены.'}
          </p>
        </section>
      ) : (
        <div className={styles.list}>
          {visibleItems.map((item) => (
            <AchievementCard key={item.code} item={item} onSelect={setSelectedItem} />
          ))}
        </div>
      )}

      <button type="button" className={styles.rulesTrigger} onClick={() => setRulesOpen(true)}>
        <span className={styles.rulesTriggerIcon} aria-hidden="true">
          <Info size={18} />
        </span>
        <span className={styles.rulesTriggerCopy}>
          <strong>Как это работает?</strong>
          <small>Правила начисления XP, ступеней и отличия авто от профиля</small>
        </span>
        <ChevronRight size={18} className={styles.rulesChevron} aria-hidden="true" />
      </button>

      <AchievementDetailSheet
        item={selectedItem}
        autoId={autoId}
        ownershipId={ownershipId}
        editable={editable}
        onClose={() => setSelectedItem(null)}
      />
      <RulesSheet open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
