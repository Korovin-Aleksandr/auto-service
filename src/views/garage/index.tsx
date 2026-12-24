import { formatDuration, intervalToDuration, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import {
  CalendarDays, CarFront, Check, ChevronLeft, ChevronRight, Coins, Fuel, Gauge, Plus, Settings, Sparkles, Trophy,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { attachmentThumbnailUrl, attachmentUrl } from '@/entities/attachment';
import {
  autoUrl, type ActiveAutoTarget, type AutoInviteDto, type AutoMemberDto, type CatalogItem, type CatalogModel,
  type GarageAuto, type OwnedAuto,
} from '@/entities/auto';
import { autoFuelTypeNames, formatFuelConsumption, profileFuelType } from '@/entities/fuel';
import type {
  AchievementScope,
  GamificationCollectionDto,
  GamificationSummaryDto,
  SeasonSummaryDto,
} from '@/entities/gamification';
import { formatSeasonPoints } from '@/entities/gamification';
import { AutoForms, CopyVin, LeaveSharedAuto, PrimaryButton } from '@/features/auto';
import { GamificationCollection, SeasonSpeedometer } from '@/features/gamification';
import { formatCalendarDate } from '@/shared/lib/calendar-date';
import { formatRubles } from '@/shared/lib/ruble-amount';
import { ScreenHeader } from '@/shared/ui/screen-header';
import { AutoSwitcher } from '@/widgets/history-navigation';

import { AutoEditorForm } from './auto-editor-form';
import styles from './garage.module.css';

const number = new Intl.NumberFormat('ru-RU');
const engineVolume = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1 });

const roadmapLevels = [
  { level: 1, label: 'Старт' },
  { level: 5, label: 'Спутник' },
  { level: 10, label: 'Проверен' },
  { level: 15, label: 'Хранитель' },
  { level: 20, label: 'Легенда' },
  { level: 50, label: 'Бессм.' },
] as const;

function roadmapStatus(currentLevel: number, milestoneLevel: number, index: number) {
  const nextMilestone = roadmapLevels[index + 1]?.level ?? Number.POSITIVE_INFINITY;
  if (currentLevel >= nextMilestone) return 'done';
  if (currentLevel >= milestoneLevel) return 'current';
  return 'locked';
}

function title(item: OwnedAuto) {
  return item.brand + ' ' + item.model;
}

function ownershipLink(item: OwnedAuto) {
  return autoUrl(item.id, item.ownershipId);
}

function settingsLink(item: OwnedAuto) {
  return autoUrl(item.id, item.ownershipId, '/settings');
}

function mileage(item: OwnedAuto) {
  return item.currentMileage ? number.format(item.currentMileage.mileage) + ' км' : '—';
}

function fuelLabel(value: string | null) {
  const id = profileFuelType(value);
  return id ? autoFuelTypeNames[id] : value;
}

function AutoSpecs({ item }: { item: OwnedAuto }) {
  const specs = [
    item.productionYear,
    item.engineVolume ? engineVolume.format(Number(item.engineVolume)) + ' л' : null,
    fuelLabel(item.fuelType),
    item.transmission,
  ].filter(Boolean);
  return specs.length > 0 && <p className={styles.specLine}>{specs.join(' · ')}</p>;
}

function AutoCover({ item, detailed = false }: { item: OwnedAuto; detailed?: boolean }) {
  return (
    <div className={styles.cover} data-detailed={detailed || undefined}>
      {item.coverImageId
        // eslint-disable-next-line @next/next/no-img-element -- приватный файл с авторизованной отдачей
        ? <img
            src={detailed
              ? attachmentUrl(item.id, item.coverImageId, item.ownershipId)
              : attachmentThumbnailUrl(item.id, item.coverImageId, item.ownershipId)}
            alt=""
            loading={detailed ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={detailed ? 'high' : undefined}
            className={styles.coverImage}
          />
        : <Image
            src="/auto-cover.webp"
            alt=""
            fill
            preload={detailed}
            sizes={detailed ? '(max-width: 752px) 100vw, 720px' : '(max-width: 640px) 100vw, 360px'}
            className={styles.coverImage}
          />}
      <div className={styles.coverBadges}>
        <span className={item.status === 'active' ? styles.activeBadge : styles.archiveBadge}>
          {item.status === 'ended' ? 'В архиве' : item.isPrimary ? '★ Основной' : 'Активный'}
        </span>
        {item.accessRole === 'editor' && <span className={styles.sharedBadge}>Совместный</span>}
        {detailed && <span className={styles.plateBadge}>{item.licensePlate}</span>}
      </div>
      {detailed && (
        <div className={styles.coverTitle}>
          <div className={styles.coverMain}>
            <h2>{item.nickname || title(item)}</h2>
            {item.nickname && <p className={styles.coverSubtitle}>{title(item)}</p>}
            <AutoSpecs item={item} />
          </div>
          <div className={styles.vinRow}>
            <span className={styles.vin}>VIN: {item.vin}</span>
            <CopyVin key={item.vin} vin={item.vin} />
          </div>
        </div>
      )}
    </div>
  );
}

function AutoCard({ item }: { item: GarageAuto }) {
  return (
    <article className={styles.card} data-archived={item.status === 'ended' || undefined}>
      <Link href={ownershipLink(item)} className={styles.cardLink}>
        <AutoCover item={item} />
        <div className={styles.cardBody}>
          <div className={styles.cardTitle}>
            <h3>{item.nickname || title(item)}</h3>
            <ChevronRight size={19} aria-hidden="true" />
          </div>
          {item.nickname && <p className={styles.muted}>{title(item)}</p>}
          <p className={styles.vin}>{item.licensePlate} · VIN: {item.vin}</p>
          <AutoSpecs item={item} />
          <dl className={styles.readings}>
            <div><dt>Пробег</dt><dd>{mileage(item)}</dd></div>
            <div><dt>События</dt><dd>{number.format(item.eventCount)}</dd></div>
            <div><dt>Расходы</dt><dd>{formatRubles(BigInt(item.totalExpenses))}</dd></div>
          </dl>
        </div>
      </Link>
      <Link
        className={styles.coverAction}
        href={settingsLink(item)}
        aria-label={`Настройки автомобиля ${item.nickname || title(item)}`}
      >
        <Settings size={17} aria-hidden="true" />
      </Link>
    </article>
  );
}

export function GarageScreen({ items }: { items: GarageAuto[] }) {
  const active = items.filter((item) => item.status === 'active');
  const archive = items.filter((item) => item.status === 'ended');
  return (
    <div className={styles.page}>
      {active.length ? (
        <section className={styles.sectionBlock} aria-label="Активные автомобили">
          <div className={styles.sectionHead}>
            <h2>Активные ({active.length})</h2>
          </div>
          <div className={styles.cards}>
            {active.map((item) => <AutoCard key={item.ownershipId} item={item} />)}
          </div>
        </section>
      ) : (
        <section className={styles.empty}>
          <CarFront size={34} aria-hidden="true" />
          <h2>{archive.length ? 'Нет активных автомобилей' : 'Гараж пока пуст'}</h2>
          <p>Добавьте автомобиль по VIN, чтобы сохранить сведения о владении.</p>
        </section>
      )}
      {!!archive.length && (
        <section className={styles.sectionBlock}>
          <div className={styles.sectionHead}>
            <h2>Архив ({archive.length})</h2>
          </div>
          <div className={styles.cards}>
            {archive.map((item) => <AutoCard key={item.ownershipId} item={item} />)}
          </div>
        </section>
      )}
      <div className={styles.heading}>
        <Link href="/garage/new" className={styles.primary}>
          <Plus size={19} aria-hidden="true" />
          Добавить автомобиль
        </Link>
      </div>
    </div>
  );
}

function BackLink({ href, children }: { href: string; children: string }) {
  return <Link className={styles.back} href={href}><ChevronLeft size={18} aria-hidden="true" />{children}</Link>;
}

function ownershipDuration(startedAt: string, lastDay: string) {
  const duration = intervalToDuration({ start: parseISO(startedAt), end: parseISO(lastDay) });
  return formatDuration(duration, { locale: ru, format: ['years', 'months'] })
    || formatDuration(duration, { locale: ru, format: ['days'] })
    || 'Менее дня';
}

type MetricProps = {
  label: string;
  value: string;
  icon: LucideIcon;
  tone?: 'green' | 'orange' | 'indigo';
};

function AutoMetric({ label, value, icon: Icon, tone }: MetricProps) {
  return (
    <div className={styles.metric}>
      <span className={styles.metricIcon} data-tone={tone}><Icon size={18} aria-hidden="true" /></span>
      <div><strong>{value}</strong><small>{label}</small></div>
    </div>
  );
}

type AutoScreenProps = {
  item: OwnedAuto;
  today: string;
  /** Whole kopecks as a decimal integer string. */
  monthlyExpenses: string | null;
  averageFuelConsumption: number | null;
  gamification: GamificationSummaryDto;
  season: SeasonSummaryDto;
  activeAutos?: ActiveAutoTarget[];
};

export function AutoScreen({
  item,
  today,
  monthlyExpenses,
  averageFuelConsumption,
  gamification,
  season,
  activeAutos = [],
}: AutoScreenProps) {
  const { level, unlockedCount, totalCount, nextUp, recentUnlocks } = gamification;
  const remainingXp = Math.max(0, level.requiredForNext - level.progressXp);
  const nextPercent = nextUp && nextUp.targetValue > 0
    ? Math.min(100, Math.round((Math.min(nextUp.currentValue, nextUp.targetValue) / nextUp.targetValue) * 100))
    : 0;
  const nextRemaining = nextUp ? Math.max(0, nextUp.targetValue - nextUp.currentValue) : 0;
  const autoLabel = item.nickname || title(item);
  const latestBadges = recentUnlocks.slice(0, 4);

  return (
    <>
      <ScreenHeader
        title={autoLabel}
        wide
        backHref="/garage?list=1"
        titleContent={
          <AutoSwitcher
            currentId={item.id}
            currentOwnershipId={item.ownershipId}
            currentLabel={autoLabel}
            isArchived={item.status === 'ended'}
            options={activeAutos.map((target) => ({
              ...target,
              href: autoUrl(target.id, target.ownershipId),
            }))}
          />
        }
        action={
          <Link className={styles.settingsAction} href={settingsLink(item)} aria-label="Настройки автомобиля">
            <Settings size={18} aria-hidden="true" />
          </Link>
        }
      />
      <div className={`${styles.page} ${styles.overview}`}>
        <div className={styles.card} data-archived={item.status === 'ended' || undefined}>
          <AutoCover item={item} detailed />
        </div>

        <section className={styles.metrics} aria-label="Показатели автомобиля">
          <AutoMetric label="Пробег" value={mileage(item)} icon={Gauge} />
          <AutoMetric label="Владение" value={ownershipDuration(item.startedAt, item.endedAt ?? today)} icon={CalendarDays} tone="indigo" />
          <AutoMetric
            label="Расчётный расход"
            value={averageFuelConsumption === null ? '—' : formatFuelConsumption(averageFuelConsumption)}
            icon={Fuel}
            tone="green"
          />
          <AutoMetric
            label="Расходы за месяц"
            value={monthlyExpenses === null ? '—' : formatRubles(BigInt(monthlyExpenses))}
            icon={Coins}
            tone="orange"
          />
        </section>

        <Link
          className={styles.passportCard}
          href={autoUrl(item.id, item.ownershipId, '/achievements')}
        >
          <div className={styles.passportHero}>
            <div className={styles.passportTop}>
              <span className={styles.passportKicker}>
                <Trophy size={15} aria-hidden="true" />
                Паспорт прогресса авто
              </span>
              <span className={styles.passportOpen}>
                Все награды
                <ChevronRight size={14} aria-hidden="true" />
              </span>
            </div>

            <div className={styles.passportBody}>
              <div className={styles.passportShield}>
                <strong>{level.level}</strong>
                <span>LVL</span>
              </div>
              <div className={styles.passportInfo}>
                <strong>{level.title}</strong>
                <small>{number.format(level.totalXp)} XP · получено {unlockedCount} из {totalCount}</small>
                <div className={styles.passportTrack} aria-hidden="true">
                  <div className={styles.passportFill} style={{ width: `${level.progressPercent}%` }} />
                </div>
                <span className={styles.passportRemaining}>
                  Ещё {number.format(remainingXp)} XP до {level.level + 1} LVL
                </span>
              </div>
            </div>

            <div className={styles.passportRoadmap} aria-hidden="true">
              {roadmapLevels.map((step, index) => {
                const status = roadmapStatus(level.level, step.level, index);
                return (
                  <div key={step.level} className={styles.roadmapStep} data-status={status}>
                    <span className={styles.roadmapNode}>
                      {status === 'done' ? '✓' : step.level === 50 ? '50+' : step.level}
                    </span>
                    <span className={styles.roadmapLabel}>{step.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className={styles.passportDetails}>
            {nextUp && (
              <div className={styles.passportNext}>
                <div className={styles.passportNextHead}>
                  <span className={styles.nextBadge}>
                    <Sparkles size={13} aria-hidden="true" />
                    В шаге от награды
                  </span>
                  <span className={styles.nextXp}>+{number.format(nextUp.xp)} XP</span>
                </div>
                <div className={styles.passportNextTitle}>
                  <strong>{nextUp.title}</strong>
                  <span>
                    {number.format(Math.min(nextUp.currentValue, nextUp.targetValue))}/{number.format(nextUp.targetValue)} {nextUp.unitLabel}
                  </span>
                </div>
                <div className={styles.nextTrack} aria-hidden="true">
                  <div className={styles.nextFill} style={{ width: `${nextPercent}%` }} />
                </div>
                {nextRemaining > 0 && (
                  <p className={styles.nextHint}>
                    Осталось {number.format(nextRemaining)} {nextUp.unitLabel}
                  </p>
                )}
              </div>
            )}

            <div className={styles.passportRecent}>
              <span className={styles.recentLabel}>Последние награды</span>
              {latestBadges.length > 0 ? (
                <div className={styles.unlockChips}>
                  {latestBadges.map((unlock) => (
                    <span key={`${unlock.code}-${unlock.tier ?? ''}-${unlock.periodYear ?? ''}`} className={styles.unlockChip}>
                      <Check size={12} strokeWidth={3} aria-hidden="true" />
                      <span>{unlock.title}</span>
                      <strong>+{number.format(unlock.xp)} XP</strong>
                    </span>
                  ))}
                </div>
              ) : (
                <p className={styles.nextHint}>
                  Добавляйте события, заправки и расходы — первые достижения появятся здесь сразу.
                </p>
              )}
            </div>

            <div className={styles.passportFooter}>
              <span>Открыть центр прогресса и наград ({unlockedCount} из {totalCount})</span>
              <ChevronRight size={16} aria-hidden="true" />
            </div>
          </div>
        </Link>

        <Link
          className={styles.ratingCard}
          href={autoUrl(item.id, item.ownershipId, '/rating')}
        >
          <SeasonSpeedometer score={season.seasonScore} size="sm" className={styles.ratingSpeedo} />
          <div className={styles.ratingBody}>
            <div className={styles.ratingTop}>
              <span className={styles.ratingTitle}>Сезон {season.title}</span>
              <span className={styles.ratingBadge} data-active={season.globalRank !== null || undefined}>
                {season.globalRank !== null
                  ? `#${season.globalRank}${season.percentile !== null ? ` · Топ ${season.percentile}%` : ''}`
                  : !season.ratingEnabled && season.projectedGlobalRank !== null
                    ? `Скрыт · ~#${season.projectedGlobalRank}`
                    : season.ineligibleReason === 'registered_after_start'
                      ? `С ${season.nextSeasonTitle}`
                      : season.ineligibleReason === 'archived'
                        ? 'Архив'
                        : 'Скрыт'}
              </span>
            </div>
            <p className={styles.ratingMeta}>
              {formatSeasonPoints(season.rawScoreTenths)} б. · ещё {season.daysRemaining} дн.
            </p>
          </div>
          <span className={styles.ratingAction}>
            <span>Рейтинг</span>
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </Link>
      </div>
    </>
  );
}

type AchievementsScreenProps = {
  item: OwnedAuto;
  collection: GamificationCollectionDto;
  season?: SeasonSummaryDto;
  initialTab?: AchievementScope;
};

export function AchievementsScreen({ item, collection, season, initialTab }: AchievementsScreenProps) {
  return (
    <>
      <ScreenHeader title="Прогресс и награды" wide backHref={ownershipLink(item)} />
      <GamificationCollection
        collection={collection}
        season={season}
        brandName={item.brand}
        modelName={item.model}
        autoLabel={item.nickname || title(item)}
        autoId={item.id}
        ownershipId={item.ownershipId}
        editable={item.status === 'active'}
        initialTab={initialTab}
      />
    </>
  );
}

export function ArchivedAutoDetails({ item }: { item: OwnedAuto }) {
  const specs = [
    ['Марка и модель', title(item)], ['Гос. номер', item.licensePlate], ['VIN', item.vin], ['Поколение', item.generation], ['Год выпуска', item.productionYear],
    ['Код двигателя', item.engineCode], ['Объём двигателя', item.engineVolume ? item.engineVolume + ' л' : null],
    ['Мощность', item.horsepower ? item.horsepower + ' л. с.' : null], ['Топливо', fuelLabel(item.fuelType)],
    ['Коробка передач', item.transmission], ['Привод', item.driveType], ['Кузов', item.bodyType], ['Цвет', item.color],
  ];
  return (
    <div className={styles.page}>
      <BackLink href={ownershipLink(item)}>К автомобилю</BackLink>
      <h1>Данные автомобиля</h1>
      <section className={styles.panel}>
        <h2>Характеристики</h2>
        <dl className={styles.specs}>
          {specs.map(([label, value]) => value === null ? null : (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      </section>
      <section className={styles.panel}>
        <h2>Владение</h2>
        <dl className={styles.specs}>
          <div><dt>Начало</dt><dd>{formatCalendarDate(item.startedAt)}</dd></div>
          {item.endedAt && <div><dt>Завершение</dt><dd>{formatCalendarDate(item.endedAt)}</dd></div>}
          {item.purchaseMileage !== null && <div><dt>Пробег при покупке</dt><dd>{number.format(item.purchaseMileage)} км</dd></div>}
          {item.saleMileage !== null && <div><dt>Пробег при завершении</dt><dd>{number.format(item.saleMileage)} км</dd></div>}
          {item.purchasePrice !== null && <div><dt>Цена покупки</dt><dd>{formatRubles(item.purchasePrice)}</dd></div>}
          {item.salePrice !== null && <div><dt>Цена продажи</dt><dd>{formatRubles(item.salePrice)}</dd></div>}
        </dl>
        {item.description && <p className={styles.description}>{item.description}</p>}
      </section>
    </div>
  );
}

type AutoEditorProps = {
  item?: OwnedAuto;
  brands: CatalogItem[];
  models: CatalogModel[];
  today: string;
  supportEmail?: string;
  coauthors?: {
    members: AutoMemberDto[];
    invites: AutoInviteDto[];
  };
};

export function AutoEditor({ item, brands, models, today, supportEmail, coauthors }: AutoEditorProps) {
  return (
    <div className={styles.page}>
      <BackLink href={item ? ownershipLink(item) : '/garage?list=1'}>{item ? 'К автомобилю' : 'Мой гараж'}</BackLink>
      <div className={styles.editorHeading}>
        <h1>{item ? 'Настройки автомобиля' : 'Добавить автомобиль'}</h1>
        {item && !item.isPrimary && <PrimaryButton id={item.id} />}
      </div>
      {item
        ? (
          <AutoEditorForm
            item={item}
            brands={brands}
            models={models}
            today={today}
            supportEmail={supportEmail}
            coauthors={coauthors}
          />
        )
        : <AutoForms brands={brands} models={models} today={today} supportEmail={supportEmail} />}
    </div>
  );
}

export function CoauthorAutoSettings({ item }: { item: OwnedAuto }) {
  const specs = [
    ['Марка и модель', title(item)], ['Гос. номер', item.licensePlate], ['VIN', item.vin], ['Поколение', item.generation], ['Год выпуска', item.productionYear],
    ['Код двигателя', item.engineCode], ['Объём двигателя', item.engineVolume ? item.engineVolume + ' л' : null],
    ['Мощность', item.horsepower ? item.horsepower + ' л. с.' : null], ['Топливо', fuelLabel(item.fuelType)],
    ['Коробка передач', item.transmission], ['Привод', item.driveType], ['Кузов', item.bodyType], ['Цвет', item.color],
  ];
  return (
    <div className={styles.page}>
      <BackLink href={ownershipLink(item)}>К автомобилю</BackLink>
      <div className={styles.editorHeading}>
        <h1>Совместный автомобиль</h1>
        {!item.isPrimary && <PrimaryButton id={item.id} />}
      </div>
      <section className={styles.panel}>
        <h2>Совместный доступ</h2>
        <LeaveSharedAuto autoId={item.id} autoLabel={item.nickname || title(item)} ownerName={item.ownerName} />
      </section>
      <section className={styles.panel}>
        <h2>Характеристики</h2>
        <dl className={styles.specs}>
          {specs.map(([label, value]) => value === null ? null : (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      </section>
      <section className={styles.panel}>
        <h2>Владение</h2>
        <dl className={styles.specs}>
          <div><dt>Владелец</dt><dd>{item.ownerName}</dd></div>
          <div><dt>Начало</dt><dd>{formatCalendarDate(item.startedAt)}</dd></div>
          {item.purchaseMileage !== null && <div><dt>Пробег при покупке</dt><dd>{number.format(item.purchaseMileage)} км</dd></div>}
          {item.purchasePrice !== null && <div><dt>Цена покупки</dt><dd>{formatRubles(item.purchasePrice)}</dd></div>}
        </dl>
        {item.description && <p className={styles.description}>{item.description}</p>}
      </section>
    </div>
  );
}

export function GarageNotFound() {
  return (
    <section className={styles.panel}>
      <h1>Автомобиль не найден</h1>
      <BackLink href="/garage?list=1">Мой гараж</BackLink>
    </section>
  );
}
