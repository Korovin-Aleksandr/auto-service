'use client';

import { ChevronRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  formatSeasonPoints,
  type SeasonGroupId,
  type SeasonSummaryDto,
} from '@/entities/gamification';
import { Modal } from '@/shared/ui/modal';

import styles from './season-breakdown-sheet.module.css';
import { SeasonSpeedometer } from './season-speedometer';

const groupTone: Record<SeasonGroupId, string> = {
  maintenance: 'var(--primary)',
  fuel: 'var(--accent-green)',
  regularity: 'var(--accent-violet)',
  expenses: 'var(--accent-amber)',
  additional_work: 'var(--accent-indigo)',
  other_events: 'var(--muted-soft)',
  repair: 'var(--accent-rose)',
};

type SeasonBreakdownSheetProps = {
  season: SeasonSummaryDto;
  brandName?: string;
  modelName?: string;
  ratingHref?: string;
  trigger: ReactNode;
  triggerClassName?: string;
};

export function SeasonBreakdownSheet({
  season,
  brandName,
  modelName,
  ratingHref,
  trigger,
  triggerClassName,
}: SeasonBreakdownSheetProps) {
  return (
    <Modal
      sheet
      title={`Сезонный рейтинг · ${season.title}`}
      trigger={trigger}
      triggerClassName={triggerClassName}
    >
      <div className={styles.sheet}>
        <div className={styles.heroCard}>
          <SeasonSpeedometer score={season.seasonScore} size="lg" />
          <div className={styles.heroInfo}>
            <strong className={styles.status}>{season.statusLabel}</strong>
            <p className={styles.subtitle}>
              {season.percentile !== null
                ? <>Вы входите в <strong>Топ {season.percentile}%</strong> участников. </>
                : !season.ratingEnabled && season.projectedGlobalRank !== null
                  ? <>
                      Автомобиль скрыт из рейтинга. Предполагаемое место: <strong>~#{season.projectedGlobalRank}</strong>
                      {season.projectedPercentile !== null ? <> (Топ {season.projectedPercentile}%)</> : null}.{' '}
                    </>
                  : season.ineligibleReason === 'registered_after_start'
                    ? <>Предварительный результат. В зачёт — с <strong>{season.nextSeasonTitle}</strong>. </>
                    : !season.ratingEnabled
                      ? <>Участие в общем топе сейчас выключено. </>
                      : null}
              До конца сезона {season.daysRemaining} дн.
            </p>
            <div className={styles.rankGrid}>
              <div className={styles.rankTile}>
                <strong>
                  {season.globalRank
                    ? `#${season.globalRank}`
                    : season.projectedGlobalRank
                      ? `~#${season.projectedGlobalRank}`
                      : '—'}
                </strong>
                <span>Общий</span>
              </div>
              <div className={styles.rankTile}>
                <strong>
                  {season.brandRank
                    ? `#${season.brandRank}`
                    : season.projectedBrandRank
                      ? `~#${season.projectedBrandRank}`
                      : '—'}
                </strong>
                <span>{brandName ?? 'Марка'}</span>
              </div>
              <div className={styles.rankTile}>
                <strong>
                  {season.modelRank
                    ? `#${season.modelRank}`
                    : season.projectedModelRank
                      ? `~#${season.projectedModelRank}`
                      : '—'}
                </strong>
                <span>{modelName ?? 'Модель'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.breakdown}>
          <h3 className={styles.breakdownTitle}>
            Из чего сложились ваши {formatSeasonPoints(season.rawScoreTenths)} б.:
          </h3>
          {season.breakdown.groups.map((group) => {
            const pct = group.maxReferenceTenths > 0
              ? Math.min(100, Math.round((group.pointsTenths / group.maxReferenceTenths) * 100))
              : 0;
            return (
              <div key={group.id} className={styles.groupRow}>
                <div className={styles.groupHead}>
                  <span className={styles.groupLabel}>{group.label}</span>
                  <strong className={styles.groupPts}>{formatSeasonPoints(group.pointsTenths)} б.</strong>
                </div>
                <div className={styles.track} aria-hidden="true">
                  <div
                    className={styles.fill}
                    style={{ width: `${pct}%`, background: groupTone[group.id] }}
                  />
                </div>
                <span className={styles.groupMeta}>{group.limitLabel}</span>
              </div>
            );
          })}
        </div>

        <div className={styles.tip}>
          <Sparkles size={15} aria-hidden="true" />
          <span>
            <strong>Совет:</strong> прикрепляйте чек или фото к заправке, расходу или событию — запись даст <strong>×1,5</strong> баллов.
          </span>
        </div>

        {ratingHref && (
          <Link href={ratingHref} className={styles.cta}>
            <span>Открыть таблицу участников рейтинга</span>
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
        )}
      </div>
    </Modal>
  );
}
