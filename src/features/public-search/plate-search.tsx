'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  CalendarDays,
  Camera,
  CarFront,
  CircleAlert,
  FileText,
  Search,
  Users,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  createPublicReportResponseSchema,
  formatLicensePlate,
  publicSearchCoverUrl,
  publicSearchResponseSchema,
  publicSearchSchema,
  type PublicSearchInput,
  type PublicSearchPreviewDto,
  type PublicSearchResponseDto,
  type PublicSearchValues,
} from '@/entities/report';
import { formatCalendarDate } from '@/shared/lib/calendar-date';
import { applyRequestError } from '@/shared/lib/form-errors';
import { RequestError, sendJson } from '@/shared/lib/json-request';
import { startNavigationLoading } from '@/shared/lib/loading';

import styles from './plate-search.module.css';

const numberFormat = new Intl.NumberFormat('ru-RU');

export function PlateSearch() {
  const router = useRouter();
  const [result, setResult] = useState<PublicSearchResponseDto | null>(null);
  const [searchError, setSearchError] = useState('');
  const [openingReport, setOpeningReport] = useState(false);
  const [reportError, setReportError] = useState('');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PublicSearchInput, unknown, PublicSearchValues>({
    resolver: zodResolver(publicSearchSchema),
    defaultValues: { licensePlate: '' },
  });

  async function onSubmit(values: PublicSearchValues) {
    setSearchError('');
    setReportError('');
    try {
      const raw = await sendJson('/api/public/search', 'POST', values);
      const parsed = publicSearchResponseSchema.safeParse(raw);
      if (!parsed.success) {
        setResult(null);
        setSearchError('Получен некорректный ответ сервера. Попробуйте позже.');
        return;
      }
      setResult(parsed.data);
    } catch (err) {
      setResult(null);
      const message = applyRequestError(err, ['licensePlate'], setError);
      if (!(err instanceof RequestError) || !err.fieldErrors?.licensePlate?.length) {
        setSearchError(err instanceof RequestError ? message : 'Не удалось выполнить поиск. Попробуйте позже.');
      }
    }
  }

  async function openFullReport(preview: PublicSearchPreviewDto) {
    if (openingReport) return;
    setOpeningReport(true);
    setReportError('');
    try {
      const raw = await sendJson('/api/public/reports', 'POST', {
        licensePlate: preview.licensePlate,
      });
      const parsed = createPublicReportResponseSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error('Не удалось сформировать отчёт.');
      }
      startNavigationLoading();
      router.push(parsed.data.url);
    } catch (err) {
      setOpeningReport(false);
      setReportError(err instanceof RequestError ? err.message : 'Не удалось открыть отчёт. Попробуйте позже.');
    }
  }

  return (
    <section className={styles.box} aria-label="Проверка автомобиля по гос. номеру">
      <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
        <label htmlFor="public-plate-input" className={styles.label}>
          Поиск по гос. номеру РФ
        </label>
        <div className={styles.plateWrap} data-invalid={Boolean(errors.licensePlate) || undefined}>
          <input
            id="public-plate-input"
            type="text"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="А 123 ВС 77"
            aria-invalid={Boolean(errors.licensePlate)}
            aria-describedby={errors.licensePlate ? 'public-plate-error' : 'public-plate-hint'}
            className={styles.plateInput}
            {...register('licensePlate')}
          />
          <span className={styles.plateRus} aria-hidden="true">
            <span className={styles.rusFlag} />
            RUS
          </span>
        </div>
        {errors.licensePlate ? (
          <p id="public-plate-error" className={styles.fieldError} role="alert">
            {errors.licensePlate.message}
          </p>
        ) : (
          <p id="public-plate-hint" className={styles.hint}>
            Без регистрации · кириллица и латиница распознаются автоматически
          </p>
        )}

        <button type="submit" className={styles.submitBtn} disabled={isSubmitting}>
          <Search size={18} aria-hidden="true" />
          {isSubmitting ? 'Ищем журнал…' : 'Проверить автомобиль'}
        </button>
      </form>

      {searchError && (
        <div className={styles.alertError} role="alert">
          <CircleAlert size={17} aria-hidden="true" />
          <span>{searchError}</span>
        </div>
      )}

      {result && !result.found && (
        <div className={styles.notFound} role="status">
          <CarFront size={22} aria-hidden="true" />
          <div>
            <strong>Журнал по номеру {formatLicensePlate(result.normalizedPlate)} не найден</strong>
            <p>
              Этот автомобиль ещё не ведётся на платформе. Владелец может добавить его в цифровой гараж после регистрации.
            </p>
          </div>
        </div>
      )}

      {result && result.found && (
        <article className={styles.previewCard} aria-label="Предварительный просмотр отчёта">
          <div className={styles.previewMedia}>
            {result.preview.hasCover && result.preview.coverToken ? (
              // eslint-disable-next-line @next/next/no-img-element -- подписанная миниатюра без EXIF для предпросмотра
              <img
                src={publicSearchCoverUrl(result.preview.coverToken)}
                alt={`${result.preview.brand} ${result.preview.model}`}
                className={styles.previewCover}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- статическая заглушка обложки
              <img src="/auto-cover.webp" alt="" className={styles.previewCover} />
            )}
            <span className={styles.previewPlate}>{formatLicensePlate(result.preview.licensePlate)}</span>
          </div>

          <div className={styles.previewBody}>
            <div className={styles.previewHead}>
              <h2>
                {result.preview.brand} {result.preview.model}
                {result.preview.productionYear ? `, ${result.preview.productionYear}` : ''}
              </h2>
              <p className={styles.maskedVin}>VIN: {result.preview.maskedVin}</p>
            </div>

            <dl className={styles.previewGrid}>
              <div className={styles.previewStat}>
                <dt>
                  <FileText size={14} aria-hidden="true" />
                  Записей в журнале
                </dt>
                <dd>{numberFormat.format(result.preview.totalRecordsCount)}</dd>
              </div>

              <div className={styles.previewStat}>
                <dt>
                  <CalendarDays size={14} aria-hidden="true" />
                  Начало ведения
                </dt>
                <dd>
                  {result.preview.journalStartedAt ? formatCalendarDate(result.preview.journalStartedAt) : '—'}
                </dd>
              </div>

              <div className={styles.previewStat}>
                <dt>
                  <Users size={14} aria-hidden="true" />
                  Периодов владения
                </dt>
                <dd>{numberFormat.format(result.preview.ownershipPeriodsCount)}</dd>
              </div>

              <div className={styles.previewStat}>
                <dt>
                  <Camera size={14} aria-hidden="true" />
                  Фото работ и деталей
                </dt>
                <dd data-present={result.preview.hasPhotos || undefined}>
                  {result.preview.hasPhotos ? `Есть (${numberFormat.format(result.preview.photosCount)})` : 'Нет'}
                </dd>
              </div>
            </dl>

            <p className={styles.previewNote}>
              Подробная история пробега, периодов владения, работ, запчастей и фото открывается на странице отчёта.
            </p>

            {reportError && (
              <div className={styles.alertError} role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                <span>{reportError}</span>
              </div>
            )}

            <button
              type="button"
              className={styles.unlockBtn}
              disabled={openingReport}
              onClick={() => openFullReport(result.preview)}
            >
              <span>{openingReport ? 'Формируем отчёт…' : 'Перейти к подробному отчёту'}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
        </article>
      )}
    </section>
  );
}
