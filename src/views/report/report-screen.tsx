import {
  CalendarDays,
  Camera,
  CarFront,
  CheckCircle2,
  Clock,
  FileText,
  Fuel,
  History,
  Lock,
  ShieldAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';

import { autoFuelTypeNames, formatFuelConsumption, profileFuelType } from '@/entities/fuel';
import {
  formatLicensePlate,
  publicReportCoverUrl,
  type AutoReportPageDto,
} from '@/entities/report';
import {
  PrintReportButton,
  ReportMileageHistory,
  ReportOwnerHistory,
  ReportPhotoGallery,
  UnlockReportButton,
} from '@/features/public-report';
import { formatCalendarDate, moscowTimeZone } from '@/shared/lib/calendar-date';
import { formatRubles } from '@/shared/lib/ruble-amount';
import { ScreenHeader } from '@/shared/ui/screen-header';

import styles from './report.module.css';

const numberFormat = new Intl.NumberFormat('ru-RU');
const engineVolumeFormat = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1 });
const dateTimeFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: moscowTimeZone,
});

type ReportScreenProps = {
  report: AutoReportPageDto;
};

function fuelLabel(value: string) {
  const id = profileFuelType(value);
  return id ? autoFuelTypeNames[id] : value;
}

export function ReportScreen({ report }: ReportScreenProps) {
  const { preview, entitlement, snapshot } = report;
  const titleText = `${preview.brand} ${preview.model}${preview.productionYear ? `, ${preview.productionYear}` : ''}`;
  const isExpired = report.status === 'expired';

  return (
    <main className={styles.screen}>
      <div className={styles.noPrint}>
        <ScreenHeader
          title={`Отчёт ${report.code}`}
          backHref="/"
          wide
          action={snapshot ? <PrintReportButton /> : undefined}
        />
      </div>

      <div className={styles.container}>
        <header className={styles.printHeader}>
          <strong>Auto-service · Цифровой отчёт по автомобилю</strong>
          <span>Код отчёта: {report.code} · Сформирован {dateTimeFormat.format(new Date(report.generatedAt))}</span>
        </header>

        <section className={styles.heroCard} aria-label="Паспорт автомобиля">
          <div className={styles.heroMedia}>
            {preview.hasCover && !isExpired ? (
              // eslint-disable-next-line @next/next/no-img-element -- публичная миниатюра обложки, зафиксированная в снимке отчёта
              <img
                src={publicReportCoverUrl(report.code)}
                alt={titleText}
                className={styles.heroCover}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- статическая заглушка обложки
              <img src="/auto-cover.webp" alt="" className={styles.heroCover} />
            )}
            <span className={styles.plateBadge}>{formatLicensePlate(preview.licensePlate)}</span>
          </div>

          <div className={styles.heroBody}>
            <div className={styles.heroTop}>
              <div>
                <span className={styles.codePill}>Отчёт #{report.code}</span>
                <h1>{titleText}</h1>
                <p className={styles.maskedVin}>VIN: {preview.maskedVin}</p>
              </div>
              <span className={styles.generatedAt}>
                <Clock size={13} aria-hidden="true" />
                {dateTimeFormat.format(new Date(report.generatedAt))}
              </span>
            </div>

            {snapshot && (
              <ul className={styles.specChips} aria-label="Характеристики автомобиля">
                {snapshot.passport.generation && <li>{snapshot.passport.generation}</li>}
                {snapshot.passport.engineVolume && (
                  <li>{engineVolumeFormat.format(Number(snapshot.passport.engineVolume))} л</li>
                )}
                {snapshot.passport.horsepower && <li>{snapshot.passport.horsepower} л.с.</li>}
                <li>{fuelLabel(snapshot.passport.fuelType)}</li>
                {snapshot.passport.transmission && <li>{snapshot.passport.transmission}</li>}
                {snapshot.passport.driveType && <li>{snapshot.passport.driveType}</li>}
                {snapshot.passport.bodyType && <li>{snapshot.passport.bodyType}</li>}
                {snapshot.passport.color && <li>{snapshot.passport.color}</li>}
                {snapshot.passport.engineCode && <li>Двигатель {snapshot.passport.engineCode}</li>}
              </ul>
            )}

            <div className={styles.disclaimer}>
              <ShieldAlert size={16} aria-hidden="true" />
              <p>
                <strong>Источник сведений (BR-03):</strong> данные в отчёте внесены владельцами автомобиля самостоятельно и не проверялись по внешним государственным базам. Полный VIN, данные о пользователях, чеки, документы и суммы расходов не публикуются.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.kpiGrid} aria-label="Сводка отчёта">
          <div className={styles.kpiCard}>
            <FileText size={16} aria-hidden="true" />
            <strong>{numberFormat.format(preview.totalRecordsCount)}</strong>
            <span>Всего записей</span>
          </div>
          <div className={styles.kpiCard}>
            <CalendarDays size={16} aria-hidden="true" />
            <strong>{preview.journalStartedAt ? formatCalendarDate(preview.journalStartedAt) : '—'}</strong>
            <span>Начало ведения</span>
          </div>
          <div className={styles.kpiCard}>
            <Users size={16} aria-hidden="true" />
            <strong>{numberFormat.format(preview.ownershipPeriodsCount)}</strong>
            <span>Периодов владения</span>
          </div>
          <div className={styles.kpiCard}>
            <Camera size={16} aria-hidden="true" />
            <strong>{preview.hasPhotos ? `Есть (${numberFormat.format(preview.photosCount)})` : 'Нет'}</strong>
            <span>Фото работ и деталей</span>
          </div>
        </section>

        {isExpired ? (
          <section className={styles.lockCard} aria-label="Срок действия отчёта истёк">
            <div className={styles.lockIcon} aria-hidden="true">
              <Clock size={24} />
            </div>
            <h2>Срок действия отчёта истёк</h2>
            <p>
              Этот снимок больше недоступен. Выполните поиск по гос. номеру на главной странице, чтобы сформировать актуальный отчёт.
            </p>
            <Link href="/" className={styles.footerPrimary}>
              <CarFront size={16} aria-hidden="true" />
              Сформировать новый отчёт
            </Link>
          </section>
        ) : !snapshot ? (
          <section className={styles.lockCard} aria-label="Доступ к подробному отчёту">
            <div className={styles.lockIcon} aria-hidden="true">
              <Lock size={24} />
            </div>
            <h2>Подробная история обслуживания закрыта</h2>
            <p>
              В полном отчёте доступны график и история пробега, смена гос. номеров, хронология работ и запчастей по периодам владения, расчётный расход топлива и фотографии работ/запчастей.
            </p>

            {entitlement.canUnlockForTest ? (
              <UnlockReportButton code={report.code} />
            ) : (
              <div className={styles.billingBox}>
                <strong>Стоимость подробного отчёта: {formatRubles(BigInt(entitlement.priceRubKopecks))}</strong>
                <p>Онлайн-оплата отчётов подключается на следующем этапе.</p>
              </div>
            )}
          </section>
        ) : (
          <>
            <ReportMileageHistory
              points={snapshot.mileageHistory}
              latestMileage={snapshot.summary.latestMileage}
              latestMileageDate={snapshot.summary.latestMileageDate}
              hasMileageAnomaly={snapshot.summary.hasMileageAnomaly}
            />

            {snapshot.plateHistory.length > 0 && (
              <section className={styles.sectionCard} aria-label="История государственных номеров">
                <div className={styles.sectionHead}>
                  <h2>
                    <History size={18} aria-hidden="true" />
                    История гос. номеров
                  </h2>
                  <span className={styles.countPill}>{snapshot.plateHistory.length}</span>
                </div>
                <ol className={styles.plateHistoryList}>
                  {snapshot.plateHistory.map((item, idx) => (
                    <li key={`${item.licensePlate}-${item.effectiveFrom}-${idx}`} className={styles.plateHistoryRow}>
                      <span className={styles.inlinePlate}>{formatLicensePlate(item.licensePlate)}</span>
                      <span className={styles.platePeriod}>
                        с {formatCalendarDate(item.effectiveFrom)}
                        {item.effectiveTo
                          ? ` по ${formatCalendarDate(item.effectiveTo)}`
                          : ' · актуальный'}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {snapshot.fuelSummary && (
              <section className={styles.sectionCard} aria-label="Сводка по топливу">
                <div className={styles.sectionHead}>
                  <div>
                    <h2>
                      <Fuel size={18} aria-hidden="true" />
                      Топливо и расчётный расход
                    </h2>
                    <p className={styles.sectionSub}>
                      Агрегированные показатели по {numberFormat.format(snapshot.fuelSummary.refuelingsCount)} заправкам (расчётные данные).
                    </p>
                  </div>
                </div>
                <div className={styles.fuelGrid}>
                  <div className={styles.fuelTile}>
                    <strong>
                      {snapshot.fuelSummary.averageConsumption !== null
                        ? formatFuelConsumption(snapshot.fuelSummary.averageConsumption)
                        : '—'}
                    </strong>
                    <span>Средний расчётный расход</span>
                  </div>
                  <div className={styles.fuelTile}>
                    <strong>{numberFormat.format(Number(snapshot.fuelSummary.totalLiters))} л</strong>
                    <span>Зафиксировано топлива</span>
                  </div>
                  <div className={styles.fuelTile}>
                    <strong>{numberFormat.format(Number(snapshot.fuelSummary.totalDistanceKm))} км</strong>
                    <span>Суммарная дистанция</span>
                  </div>
                </div>
              </section>
            )}

            <ReportOwnerHistory
              code={report.code}
              ownerPeriods={snapshot.ownerPeriods}
              totalEventsCount={snapshot.summary.eventsCount}
            />

            <ReportPhotoGallery code={report.code} attachments={snapshot.attachments} />

            <section className={`${styles.footerCta} ${styles.noPrint}`}>
              <CheckCircle2 size={22} aria-hidden="true" />
              <div>
                <strong>Ведите такой же прозрачный журнал для своего авто</strong>
                <p>Сохраняйте ТО, ремонты, пробег и фото работ — это повышает доверие при продаже автомобиля.</p>
              </div>
              <div className={styles.footerActions}>
                <Link href="/register" className={styles.footerPrimary}>Создать гараж</Link>
                <Link href="/" className={styles.footerSecondary}>
                  <CarFront size={15} aria-hidden="true" />
                  Проверить другое авто
                </Link>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
