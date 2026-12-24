'use client';

import {
  Award,
  CalendarDays,
  CarFront,
  Check,
  ChevronRight,
  Clock,
  Crown,
  EyeOff,
  FileText,
  Info,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import { useRef, useState } from 'react';

import {
  achievementTierLabels,
  formatSeasonPoints,
  ratingParticipantCardResponseSchema,
  seasonScoreColor,
  type LeaderboardEntryDto,
  type LeaderboardSegment,
  type RatingParticipantCardDto,
  type SeasonLeaderboardPageDto,
} from '@/entities/gamification';
import { formatCalendarDate, moscowTimeZone } from '@/shared/lib/calendar-date';
import { fetchJson, RequestError } from '@/shared/lib/json-request';
import { Modal } from '@/shared/ui/modal';

import { RatingVisibilityToggle } from './rating-visibility-toggle';
import { SeasonBreakdownSheet } from './season-breakdown-sheet';
import styles from './season-leaderboard.module.css';
import { SeasonSpeedometer } from './season-speedometer';

const numberFormat = new Intl.NumberFormat('ru-RU');
const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: moscowTimeZone });

type SeasonLeaderboardProps = {
  data: SeasonLeaderboardPageDto;
  autoId: string;
  autoLabel: string;
  isActiveOwnership: boolean;
};

function rankTone(rank: number): 'gold' | 'silver' | 'bronze' | undefined {
  if (rank === 1) return 'gold';
  if (rank === 2) return 'silver';
  if (rank === 3) return 'bronze';
  return undefined;
}

function formatTrackedDuration(days: number): string {
  if (days >= 365) {
    const years = Math.floor(days / 365);
    const months = Math.floor((days % 365) / 30);
    return months > 0 ? `${years} г. ${months} мес.` : `${years} г.`;
  }
  if (days >= 30) {
    const months = Math.floor(days / 30);
    return `${months} мес.`;
  }
  return `${days} дн.`;
}

function ParticipantRow({
  entry,
  onSelect,
}: {
  entry: LeaderboardEntryDto;
  onSelect: (entry: LeaderboardEntryDto) => void;
}) {
  const barColor = seasonScoreColor(entry.seasonScore);
  const title = `${entry.brand} ${entry.model}${entry.productionYear ? ` · ${entry.productionYear}` : ''}`;

  return (
    <li className={styles.rowItem}>
      <button
        type="button"
        className={styles.row}
        data-current={entry.isCurrentAuto || undefined}
        onClick={() => onSelect(entry)}
        aria-label={`Открыть карточку участника ${title}`}
      >
        <span className={styles.rank} data-medal={rankTone(entry.rank)}>
          {entry.rank === 1 ? <Crown size={14} aria-hidden="true" /> : null}
          #{entry.rank}
        </span>

        <div className={styles.thumb}>
          {entry.hasCover ? (
            // eslint-disable-next-line @next/next/no-img-element -- авторизованная отдача миниатюры участника рейтинга
            <img
              src={`/api/rating/autos/${entry.autoId}/cover`}
              alt=""
              loading="lazy"
              decoding="async"
              className={styles.thumbImg}
            />
          ) : (
            <CarFront size={20} aria-hidden="true" />
          )}
        </div>

        <div className={styles.rowBody}>
          <div className={styles.rowTitleLine}>
            <strong className={styles.rowTitle}>{title}</strong>
            {entry.isCurrentAuto && <span className={styles.youBadge}>Ваш авто</span>}
          </div>
          <div className={styles.rowMeta}>
            <span className={styles.plate}>{entry.licensePlate}</span>
            <span className={styles.lvlPill}>{entry.carLevel} LVL</span>
          </div>
          <div className={styles.rowBar}>
            <div className={styles.rowTrack} aria-hidden="true">
              <div className={styles.rowFill} style={{ width: `${entry.seasonScore}%`, background: barColor }} />
            </div>
            <span className={styles.rowPoints}>{formatSeasonPoints(entry.rawScoreTenths)} б.</span>
          </div>
        </div>

        <div className={styles.rowScore}>
          <strong style={{ color: barColor }}>{entry.seasonScore}</strong>
          <small>/ 100</small>
        </div>
      </button>
    </li>
  );
}

export function SeasonLeaderboard({ data, autoId, autoLabel, isActiveOwnership }: SeasonLeaderboardProps) {
  const [segment, setSegment] = useState<LeaderboardSegment>('global');
  const [selectedEntry, setSelectedEntry] = useState<LeaderboardEntryDto | null>(null);
  const [participantCard, setParticipantCard] = useState<RatingParticipantCardDto | null>(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [cardError, setCardError] = useState('');

  const requestSeqRef = useRef(0);

  const { season, brandName, modelName, trophies } = data;
  const entries = segment === 'global' ? data.global : segment === 'brand' ? data.brand : data.model;
  const nextStartLabel = dateFormat.format(new Date(season.nextSeasonStartsAt));
  const isProjected = !season.ratingEnabled && season.projectedGlobalRank !== null;

  function closeParticipantDialog() {
    requestSeqRef.current += 1;
    setSelectedEntry(null);
    setParticipantCard(null);
    setCardLoading(false);
    setCardError('');
  }

  async function openParticipantDialog(entry: LeaderboardEntryDto) {
    const reqId = requestSeqRef.current + 1;
    requestSeqRef.current = reqId;
    setSelectedEntry(entry);
    setParticipantCard(null);
    setCardError('');
    setCardLoading(true);

    try {
      const raw = await fetchJson(`/api/rating/autos/${entry.autoId}/card`);
      if (requestSeqRef.current !== reqId) return;
      const parsed = ratingParticipantCardResponseSchema.safeParse(raw);
      if (!parsed.success) {
        setCardError('Не удалось загрузить карточку участника.');
      } else {
        setParticipantCard(parsed.data.card);
      }
    } catch (err) {
      if (requestSeqRef.current !== reqId) return;
      setCardError(err instanceof RequestError ? err.message : 'Не удалось загрузить карточку участника.');
    } finally {
      if (requestSeqRef.current === reqId) setCardLoading(false);
    }
  }

  const dialogTitle = selectedEntry
    ? `${selectedEntry.brand} ${selectedEntry.model}${selectedEntry.productionYear ? ` · ${selectedEntry.productionYear}` : ''}`
    : 'Карточка участника';

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-label="Показатель автомобиля в текущем сезоне">
        <div className={styles.heroHead}>
          <div>
            <span className={styles.kicker}>Квартальное соревнование · {season.title}</span>
            <h2>{autoLabel}</h2>
          </div>
          <span className={styles.daysBadge}>
            <Clock size={13} aria-hidden="true" />
            {season.daysRemaining} дн.
          </span>
        </div>

        <div className={styles.heroBody}>
          <SeasonSpeedometer score={season.seasonScore} size="lg" className={styles.heroSpeedo} />
          <div className={styles.heroStats}>
            <strong className={styles.heroStatus}>{season.statusLabel}</strong>
            <p className={styles.heroPoints}>
              Набрано <strong>{formatSeasonPoints(season.rawScoreTenths)}</strong> из {season.targetPoints} б.
              {season.percentile !== null && <> · <strong>Топ {season.percentile}%</strong></>}
              {isProjected && season.projectedPercentile !== null && (
                <> · <strong>~Топ {season.projectedPercentile}%</strong></>
              )}
            </p>
            <div className={styles.heroRanks}>
              <div>
                <strong>
                  {season.globalRank
                    ? `#${season.globalRank}`
                    : season.projectedGlobalRank
                      ? `~#${season.projectedGlobalRank}`
                      : '—'}
                </strong>
                <span>Общий ({season.globalParticipants})</span>
              </div>
              <div>
                <strong>
                  {season.brandRank
                    ? `#${season.brandRank}`
                    : season.projectedBrandRank
                      ? `~#${season.projectedBrandRank}`
                      : '—'}
                </strong>
                <span>{brandName} ({season.brandParticipants})</span>
              </div>
              <div>
                <strong>
                  {season.modelRank
                    ? `#${season.modelRank}`
                    : season.projectedModelRank
                      ? `~#${season.projectedModelRank}`
                      : '—'}
                </strong>
                <span>{modelName} ({season.modelParticipants})</span>
              </div>
            </div>
          </div>
        </div>

        {isProjected && (
          <div className={styles.notice} data-tone="projected">
            <EyeOff size={16} aria-hidden="true" />
            <p>
              Публичность выключена — автомобиль скрыт из таблицы. С текущими баллами он мог бы занимать{' '}
              <strong>~#{season.projectedGlobalRank}</strong> место в общем рейтинге
              {season.projectedPercentile !== null ? ` (Топ ${season.projectedPercentile}%)` : ''}.
            </p>
          </div>
        )}

        {season.ineligibleReason === 'registered_after_start' && (
          <div className={styles.notice} data-tone="info">
            <Info size={16} aria-hidden="true" />
            <p>
              Участники текущего квартала формируются из зарегистрированных до старта сезона.
              Сейчас вы видите <strong>предварительный результат</strong> — в официальный зачёт автомобиль войдёт с <strong>{season.nextSeasonTitle}</strong> ({nextStartLabel}).
            </p>
          </div>
        )}

        {season.ineligibleReason === 'archived' && (
          <div className={styles.notice} data-tone="muted">
            <Info size={16} aria-hidden="true" />
            <p>Завершённый период владения не участвует в текущем рейтинге.</p>
          </div>
        )}

        <SeasonBreakdownSheet
          season={season}
          brandName={brandName}
          modelName={modelName}
          triggerClassName={styles.breakdownTrigger}
          trigger={
            <>
              <span className={styles.breakdownTriggerLabel}>
                <SlidersHorizontal size={15} aria-hidden="true" />
                Из чего сложились баллы ({formatSeasonPoints(season.rawScoreTenths)} б.)
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </>
          }
        />
      </section>

      {isActiveOwnership && (
        <section className={styles.optInPanel}>
          <RatingVisibilityToggle autoId={autoId} initialEnabled={season.ratingEnabled} />
        </section>
      )}

      <section className={styles.boardSection} aria-label="Участники рейтинга">
        <div className={styles.segmentTabs} role="tablist" aria-label="Сегмент рейтинга">
          <button
            type="button"
            role="tab"
            aria-selected={segment === 'global'}
            className={styles.segmentTab}
            data-active={segment === 'global' || undefined}
            onClick={() => setSegment('global')}
          >
            Общий ({data.global.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={segment === 'brand'}
            className={styles.segmentTab}
            data-active={segment === 'brand' || undefined}
            onClick={() => setSegment('brand')}
          >
            {brandName} ({data.brand.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={segment === 'model'}
            className={styles.segmentTab}
            data-active={segment === 'model' || undefined}
            onClick={() => setSegment('model')}
          >
            {modelName} ({data.model.length})
          </button>
        </div>

        {entries.length > 0 ? (
          <>
            <p className={styles.boardHint}>Нажмите на участника, чтобы посмотреть его карточку и достижения.</p>
            <ol className={styles.list}>
              {entries.map((entry) => (
                <ParticipantRow key={entry.autoId} entry={entry} onSelect={openParticipantDialog} />
              ))}
            </ol>
          </>
        ) : (
          <div className={styles.empty}>
            <Trophy size={30} aria-hidden="true" />
            <h3>В этом сегменте пока нет участников</h3>
            <p>
              В таблицу попадают автомобили, зарегистрированные до начала квартала {season.title} с включённым участием в рейтинге.
              Следующий квартал ({season.nextSeasonTitle}) стартует {nextStartLabel}.
            </p>
          </div>
        )}
      </section>

      {trophies.length > 0 && (
        <section className={styles.trophiesSection} aria-label="Кубки завершённых сезонов">
          <div className={styles.sectionHead}>
            <h3>Кубки завершённых сезонов</h3>
          </div>
          <div className={styles.trophiesGrid}>
            {trophies.map((trophy) => (
              <article key={`${trophy.seasonCode}-${trophy.code}`} className={styles.trophyCard}>
                <span className={styles.trophyIcon} aria-hidden="true">
                  <Award size={18} />
                </span>
                <div className={styles.trophyBody}>
                  <strong>{trophy.title}</strong>
                  <small>
                    {trophy.seasonTitle}
                    {trophy.rank ? ` · #${trophy.rank}` : ''}
                  </small>
                </div>
                <span className={styles.trophyXp}>+{numberFormat.format(trophy.xpAwarded)} XP</span>
              </article>
            ))}
          </div>
        </section>
      )}

      <Modal
        sheet
        open={Boolean(selectedEntry)}
        onClose={closeParticipantDialog}
        title={dialogTitle}
      >
        {cardLoading && (
          <p className={styles.dialogState} role="status">
            Загружаем карточку участника…
          </p>
        )}

        {!cardLoading && cardError && (
          <p className={styles.dialogError} role="alert">
            {cardError}
          </p>
        )}

        {!cardLoading && !cardError && participantCard && (
            <div className={styles.cardSheet}>
              <div className={styles.cardHeader}>
                <div className={styles.cardCover}>
                  {participantCard.hasCover ? (
                    // eslint-disable-next-line @next/next/no-img-element -- авторизованная отдача обложки участника рейтинга
                    <img
                      src={`/api/rating/autos/${participantCard.autoId}/cover`}
                      alt=""
                      className={styles.cardCoverImg}
                    />
                  ) : (
                    <CarFront size={28} aria-hidden="true" />
                  )}
                </div>
                <div className={styles.cardIdentity}>
                  <div className={styles.cardPills}>
                    <span className={styles.plate}>{participantCard.licensePlate}</span>
                    <span className={styles.lvlPill}>
                      {participantCard.carLevel} LVL · {participantCard.carTitle}
                    </span>
                  </div>
                  <p className={styles.cardSeasonLine}>
                    Сезон {participantCard.seasonTitle}: <strong>{participantCard.seasonScore} / 100</strong>{' '}
                    ({formatSeasonPoints(participantCard.rawScoreTenths)} б.)
                    {participantCard.globalRank !== null ? ` · #${participantCard.globalRank}` : ''}
                  </p>
                </div>
              </div>

              <div className={styles.cardMetrics}>
                <div className={styles.cardMetric}>
                  <FileText size={16} aria-hidden="true" />
                  <strong>{numberFormat.format(participantCard.totalRecordsCount)}</strong>
                  <span>Записей в журнале</span>
                </div>
                <div className={styles.cardMetric}>
                  <CalendarDays size={16} aria-hidden="true" />
                  <strong>{formatTrackedDuration(participantCard.daysTracked)}</strong>
                  <span>
                    {participantCard.journalStartedAt
                      ? `С ${formatCalendarDate(participantCard.journalStartedAt)}`
                      : 'Стаж журнала'}
                  </span>
                </div>
                <div className={styles.cardMetric}>
                  <Trophy size={16} aria-hidden="true" />
                  <strong>{numberFormat.format(participantCard.unlockedAchievements.length)}</strong>
                  <span>Достижений</span>
                </div>
              </div>

              <div className={styles.cardSection}>
                <h3>Полученные достижения</h3>
                {participantCard.unlockedAchievements.length > 0 ? (
                  <ul className={styles.achievementList}>
                    {participantCard.unlockedAchievements.map((item) => (
                      <li
                        key={`${item.code}-${item.tier ?? ''}-${item.periodYear ?? ''}`}
                        className={styles.achievementItem}
                      >
                        <span className={styles.achievementCheck} aria-hidden="true">
                          <Check size={13} strokeWidth={3} />
                        </span>
                        <div className={styles.achievementText}>
                          <strong>{item.title}</strong>
                          {(item.tier || item.periodYear) && (
                            <small>
                              {item.tier ? achievementTierLabels[item.tier] : ''}
                              {item.tier && item.periodYear ? ' · ' : ''}
                              {item.periodYear ? `${item.periodYear} г.` : ''}
                            </small>
                          )}
                        </div>
                        <span className={styles.achievementXp}>+{numberFormat.format(item.xpAwarded)} XP</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.cardEmpty}>Достижения этого автомобиля пока в процессе открытия.</p>
                )}
              </div>

              {participantCard.seasonTrophies.length > 0 && (
                <div className={styles.cardSection}>
                  <h3>Кубки сезонов</h3>
                  <ul className={styles.achievementList}>
                    {participantCard.seasonTrophies.map((trophy) => (
                      <li key={`${trophy.seasonCode}-${trophy.code}`} className={styles.achievementItem}>
                        <span className={styles.trophyMiniIcon} aria-hidden="true">
                          <Award size={14} />
                        </span>
                        <div className={styles.achievementText}>
                          <strong>{trophy.title}</strong>
                          <small>
                            {trophy.seasonTitle}
                            {trophy.rank ? ` · #${trophy.rank}` : ''}
                          </small>
                        </div>
                        <span className={styles.achievementXp}>+{numberFormat.format(trophy.xpAwarded)} XP</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className={styles.cardPrivacyNote}>
                <ShieldCheck size={15} aria-hidden="true" />
                <span>
                  В карточке рейтинга не раскрываются VIN, конкретные работы, расходы и вложения.
                </span>
              </div>
            </div>
        )}
      </Modal>
    </div>
  );
}
