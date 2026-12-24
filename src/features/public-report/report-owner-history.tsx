'use client';

import { Info, UserRound, Wrench } from 'lucide-react';
import { useState } from 'react';

import {
  eventCategories,
  eventItemTypes,
  executionTypes,
  type EventCategoryId,
} from '@/entities/auto-event';
import {
  publicReportAttachmentUrl,
  type ReportAttachmentDto,
  type ReportOwnerPeriodDto,
} from '@/entities/report';
import { formatCalendarDate } from '@/shared/lib/calendar-date';

import { PhotoLightbox } from './photo-lightbox';
import styles from './public-report.module.css';

const numberFormat = new Intl.NumberFormat('ru-RU');

type ReportOwnerHistoryProps = {
  code: string;
  ownerPeriods: ReportOwnerPeriodDto[];
  totalEventsCount: number;
};

export function ReportOwnerHistory({
  code,
  ownerPeriods,
  totalEventsCount,
}: ReportOwnerHistoryProps) {
  const [selectedCategory, setSelectedCategory] = useState<EventCategoryId | 'all'>('all');
  const [lightbox, setLightbox] = useState<ReportAttachmentDto | null>(null);

  const categoriesPresent = Array.from(
    new Set(ownerPeriods.flatMap((period) => period.events.map((event) => event.categoryId))),
  );

  const periodsWithFilteredEvents = ownerPeriods.map((period) => ({
    ...period,
    visibleEvents:
      selectedCategory === 'all'
        ? period.events
        : period.events.filter((event) => event.categoryId === selectedCategory),
  }));

  return (
    <section className={styles.sectionCard} aria-label="Журнал обслуживания и работ по владельцам">
      <div className={styles.sectionHead}>
        <div>
          <h2>
            <Wrench size={18} aria-hidden="true" />
            История обслуживания по владельцам
          </h2>
          <p className={styles.sectionSub}>
            Хронология работ, запчастей и фото с разбивкой по периодам владения без раскрытия персональных данных.
          </p>
        </div>
        <span className={styles.countPill}>{totalEventsCount}</span>
      </div>

      {categoriesPresent.length > 1 && (
        <div className={`${styles.filterRow} ${styles.noPrint}`} role="tablist" aria-label="Фильтр по категориям">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            className={styles.filterChip}
            data-active={selectedCategory === 'all' || undefined}
            onClick={() => setSelectedCategory('all')}
          >
            Все ({totalEventsCount})
          </button>
          {categoriesPresent.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat}
              className={styles.filterChip}
              data-active={selectedCategory === cat || undefined}
              onClick={() => setSelectedCategory(cat)}
            >
              {eventCategories[cat]}
            </button>
          ))}
        </div>
      )}

      {periodsWithFilteredEvents.length > 0 ? (
        <div className={styles.ownerGroups}>
          {periodsWithFilteredEvents.map((period) => (
            <section
              key={`${period.ownerNumber}-${period.startedAt}`}
              className={styles.ownerGroup}
              aria-label={`Владелец ${period.ownerNumber}`}
            >
              <header className={styles.ownerHeader}>
                <div className={styles.ownerBadgeRow}>
                  <span className={styles.ownerBadge} data-active={period.status === 'active' || undefined}>
                    <UserRound size={13} aria-hidden="true" />
                    Владелец {period.ownerNumber}
                  </span>
                  <span className={styles.ownerPeriodText}>
                    с {formatCalendarDate(period.startedAt)}
                    {period.endedAt ? ` по ${formatCalendarDate(period.endedAt)}` : ' — по настоящее время'}
                  </span>
                </div>
                <span className={styles.countPill}>
                  {selectedCategory === 'all'
                    ? `${period.eventsCount} запис.`
                    : `${period.visibleEvents.length} из ${period.eventsCount}`}
                </span>
              </header>

              {period.visibleEvents.length > 0 ? (
                <ol className={styles.timeline}>
                  {period.visibleEvents.map((event) => (
                    <li key={event.id} className={styles.eventCard}>
                      <div className={styles.eventTop}>
                        <span className={styles.categoryPill}>{eventCategories[event.categoryId]}</span>
                        <span className={styles.eventDate}>
                          {formatCalendarDate(event.eventDate)}
                          {event.mileage !== null ? ` · ${numberFormat.format(event.mileage)} км` : ''}
                        </span>
                      </div>

                      <h3 className={styles.eventTitle}>{event.title}</h3>

                      {(event.executionType !== 'unspecified' || event.serviceCenterName || event.revisionCount > 0 || event.backdated) && (
                        <div className={styles.eventBadges}>
                          {event.executionType !== 'unspecified' && (
                            <span className={styles.metaChip}>
                              {executionTypes[event.executionType]}
                              {event.serviceCenterName ? ` · ${event.serviceCenterName}` : ''}
                            </span>
                          )}
                          {event.executionType === 'unspecified' && event.serviceCenterName && (
                            <span className={styles.metaChip}>{event.serviceCenterName}</span>
                          )}
                          {event.revisionCount > 0 && (
                            <span className={styles.editedChip}>Редактировалась ({event.revisionCount})</span>
                          )}
                          {event.backdated && (
                            <span className={styles.backdatedChip}>Внесено позже</span>
                          )}
                        </div>
                      )}

                      {event.description && <p className={styles.eventDesc}>{event.description}</p>}

                      {event.items.length > 0 && (
                        <ul className={styles.itemsList}>
                          {event.items.map((item, idx) => (
                            <li key={`${event.id}-item-${idx}`} className={styles.itemRow}>
                              <span className={styles.itemType}>{eventItemTypes[item.type]}</span>
                              <div className={styles.itemMain}>
                                <strong>{item.name}</strong>
                                {(item.manufacturer || item.partNumber || item.quantity) && (
                                  <small>
                                    {[
                                      item.manufacturer,
                                      item.partNumber ? `Арт. ${item.partNumber}` : null,
                                      item.quantity ? `× ${item.quantity.replace(/\.?0+$/, '')}` : null,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </small>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}

                      {event.attachments.length > 0 && (
                        <div className={styles.eventAttachments}>
                          {event.attachments.map((att) => (
                            <button
                              key={att.id}
                              type="button"
                              className={styles.attThumbBtn}
                              onClick={() => setLightbox(att)}
                              aria-label={`Открыть фото: ${att.fileName}`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element -- разрешённое фото работ/запчастей открытого отчёта */}
                              <img
                                src={publicReportAttachmentUrl(code, att.id, att.hasThumbnail ? 'thumbnail' : undefined)}
                                alt={att.fileName}
                                loading="lazy"
                                decoding="async"
                                className={styles.attThumbImg}
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <div className={styles.emptyBlock}>
                  <Info size={18} aria-hidden="true" />
                  <p>
                    {selectedCategory === 'all'
                      ? 'В этом периоде владения событий обслуживания не зафиксировано.'
                      : 'В этом периоде нет записей выбранной категории.'}
                  </p>
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className={styles.emptyBlock}>
          <Info size={20} aria-hidden="true" />
          <p>Записей обслуживания пока нет.</p>
        </div>
      )}

      <PhotoLightbox code={code} item={lightbox} onClose={() => setLightbox(null)} />
    </section>
  );
}
