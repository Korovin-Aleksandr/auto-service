'use client';

import { Award, CarFront, ChevronRight, Clock, Crown, Info, SlidersHorizontal, Trophy } from 'lucide-react';
import { useState } from 'react';

import {
  formatSeasonPoints,
  seasonScoreColor,
  type LeaderboardEntryDto,
  type LeaderboardSegment,
  type SeasonLeaderboardPageDto,
} from '@/entities/gamification';
import { moscowTimeZone } from '@/shared/lib/calendar-date';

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

function ParticipantRow({ entry }: { entry: LeaderboardEntryDto }) {
  const barColor = seasonScoreColor(entry.seasonScore);
  const title = `${entry.brand} ${entry.model}${entry.productionYear ? ` · ${entry.productionYear}` : ''}`;

  return (
    <li className={styles.row} data-current={entry.isCurrentAuto || undefined}>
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
    </li>
  );
}

export function SeasonLeaderboard({ data, autoId, autoLabel, isActiveOwnership }: SeasonLeaderboardProps) {
  const [segment, setSegment] = useState<LeaderboardSegment>('global');
  const { season, brandName, modelName, trophies } = data;

  const entries = segment === 'global' ? data.global : segment === 'brand' ? data.brand : data.model;
  const nextStartLabel = dateFormat.format(new Date(season.nextSeasonStartsAt));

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
            </p>
            <div className={styles.heroRanks}>
              <div>
                <strong>{season.globalRank ? `#${season.globalRank}` : '—'}</strong>
                <span>Общий ({season.globalParticipants})</span>
              </div>
              <div>
                <strong>{season.brandRank ? `#${season.brandRank}` : '—'}</strong>
                <span>{brandName} ({season.brandParticipants})</span>
              </div>
              <div>
                <strong>{season.modelRank ? `#${season.modelRank}` : '—'}</strong>
                <span>{modelName} ({season.modelParticipants})</span>
              </div>
            </div>
          </div>
        </div>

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
          <ol className={styles.list}>
            {entries.map((entry) => (
              <ParticipantRow key={entry.autoId} entry={entry} />
            ))}
          </ol>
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
    </div>
  );
}
