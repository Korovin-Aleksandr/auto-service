'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Clock3, Coins, Fuel, Route } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useMemo, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { fuelTypeNames, gasolineGradeIds, type FuelRecordDto, type FuelValues } from '@/entities/fuel';
import { applyRequestError } from '@/shared/lib/form-errors';
import { RequestError, sendJson } from '@/shared/lib/json-request';
import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';
import { formatPriceInput } from '@/shared/lib/ruble-amount';
import { DatePicker } from '@/shared/ui/date-picker';
import { Field, Submit } from '@/shared/ui/form-field';

import { moscowDateTime } from './date-time';
import { fuelFormSchema, type FuelDraft } from './fuel-form-schema';
import styles from './fuel-form.module.css';

type FuelFormProps = {
  historyApi: string;
  detailUrl: string;
  today: string;
  startedAt: string;
  initialTime: string;
  showGasolineGrades: boolean;
  record?: FuelRecordDto;
  extraSection?: ReactNode;
  hasExtraChanges?: boolean;
  onSaveExtra?: () => Promise<void>;
};

const savedRecordSchema = z.object({ record: z.object({ id: z.uuid() }) });
const previewMoney = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const previewRate = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const previewCons = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function parseDecimalDraft(value: string | undefined) {
  if (!value) return null;
  const parsed = Number(value.trim().replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function FuelForm({
  historyApi, detailUrl, today, startedAt, initialTime, showGasolineGrades, record, extraSection, hasExtraChanges = false,
  onSaveExtra,
}: FuelFormProps) {
  const router = useRouter();
  const gradeErrorId = useId();
  const requestId = useRef<string | null>(null);
  const submitting = useRef(false);
  const currentVersion = useRef(record?.version ?? 1);
  const [leaving, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const [pendingMileage, setPendingMileage] = useState<string>();
  const resolver = useMemo(
    () => zodResolver(fuelFormSchema(initialTime, showGasolineGrades, startedAt)),
    [initialTime, showGasolineGrades, startedAt],
  );
  const { control, register, handleSubmit, getValues, reset, setError, clearErrors, formState } = useForm<FuelDraft, unknown, FuelValues>({
    resolver,
    defaultValues: {
      ...moscowDateTime(initialTime),
      fuelType: showGasolineGrades ? record?.fuelType ?? '' : '',
      liters: record?.liters.replace('.', ',') ?? '',
      pricePerLiter: formatPriceInput(record?.pricePerLiter ?? null).replace('.', ','),
      distanceKm: record?.distanceKm?.replace('.', ',') ?? '',
    },
  });
  const [date, time, watchedLiters, watchedPrice, watchedDistance] = useWatch({
    control,
    name: ['date', 'time', 'liters', 'pricePerLiter', 'distanceKm'],
  });
  const warning = pendingMileage === date + 'T' + time;
  const busy = formState.isSubmitting || leaving;
  const errors = formState.errors;

  const litersNum = parseDecimalDraft(watchedLiters);
  const priceNum = parseDecimalDraft(watchedPrice);
  const distanceNum = parseDecimalDraft(watchedDistance);
  const previewPayment = litersNum && priceNum ? litersNum * priceNum : null;
  const previewConsumption = litersNum && distanceNum ? (litersNum * 100) / distanceNum : null;
  const previewCostPerKm = previewPayment && distanceNum ? previewPayment / distanceNum : null;

  async function save(values: FuelValues, confirmMileage = false) {
    if (submitting.current) return;
    if (record && !formState.isDirty && !hasExtraChanges) return;
    submitting.current = true;
    setMessage('');
    setPendingMileage(undefined);
    clearErrors();
    const submittedDate = getValues('date') + 'T' + getValues('time');

    try {
      await trackRequestLoading(async () => {
        const body = { ...values, confirmMileage };
        let result: unknown;
        if (record) {
          if (formState.isDirty) {
            const [path, query] = historyApi.split('?');
            result = await sendJson(`${path}/${record.id}?${query}`, 'PATCH', {
              ...body, version: currentVersion.current,
            });
            currentVersion.current += 1;
            reset(getValues());
          }
          if (hasExtraChanges && onSaveExtra) {
            await onSaveExtra();
          }
        } else {
          requestId.current ??= crypto.randomUUID();
          result = await sendJson(historyApi, 'POST', { ...body, requestId: requestId.current });
        }
        const saved = savedRecordSchema.safeParse(result);
        const savedId = saved.success ? saved.data.record.id : record?.id;
        const id = savedId ? `&recordId=${savedId}` : '';
        const targetHref = `${detailUrl}${id}`;
        startNavigationLoading(targetHref);
        startTransition(() => {
          router.replace(targetHref);
          router.refresh();
        });
      });
    } catch (error) {
      submitting.current = false;
      if (error instanceof RequestError && error.code === 'MILEAGE_CONFIRMATION_REQUIRED') {
        setPendingMileage(submittedDate);
        return;
      }
      const timeError = error instanceof RequestError ? error.fieldErrors?.refueledAt?.[0] : undefined;
      if (timeError) setError('time', { type: 'server', message: timeError }, { shouldFocus: true });
      const fields = showGasolineGrades ? ['fuelType', 'liters', 'pricePerLiter', 'distanceKm'] as const
        : ['liters', 'pricePerLiter', 'distanceKm'] as const;
      setMessage(applyRequestError(error, fields, setError));
    }
  }

  function submitFuel(values: FuelValues) {
    return save(values);
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    void handleSubmit(submitFuel)(event);
  }

  function confirmMileageChange() {
    void handleSubmit((values) => save(values, true))();
  }

  return <form className={styles.form} noValidate onSubmit={submitForm}>
    <div className={styles.previewBanner} aria-live="polite">
      <div className={styles.previewLabel}>Расчёт по этой заправке (предварительный)</div>
      <div className={styles.previewGrid}>
        <div>
          <strong>{previewPayment !== null ? `${previewMoney.format(Math.round(previewPayment))} ₽` : '—'}</strong>
          <small>Оплата</small>
        </div>
        <div>
          <strong>{previewConsumption !== null ? `${previewCons.format(previewConsumption)} л` : '—'}</strong>
          <small>Расчёт./100 км</small>
        </div>
        <div>
          <strong>{previewCostPerKm !== null ? `${previewRate.format(previewCostPerKm)} ₽` : '—'}</strong>
          <small>Цена 1 км</small>
        </div>
      </div>
    </div>
    <div className={styles.fields}>
      <Controller control={control} name="date" render={({ field, fieldState }) => (
        <Field label="Дата заправки" error={fieldState.error?.message}>
          {(props) => <DatePicker {...props} {...field} label="Дата заправки" min={startedAt} max={today} required />}
        </Field>
      )} />
      <Field label="Время, МСК" error={errors.time?.message} icon={<Clock3 size={18} />}>
        {(props) => <input {...props} {...register('time')} type="time" step={1} required />}
      </Field>
    </div>
    {showGasolineGrades && <fieldset className={styles.gradeField} aria-describedby={errors.fuelType ? gradeErrorId : undefined}>
      <legend>Марка бензина</legend>
      <div className={styles.gradeOptions}>
        {gasolineGradeIds.map((id) => <label className={styles.grade} key={id}>
          <input type="radio" value={id} {...register('fuelType')} required />
          <span>{fuelTypeNames[id]}</span>
        </label>)}
      </div>
      {errors.fuelType && <p className={styles.error} id={gradeErrorId} role="alert">{errors.fuelType.message}</p>}
    </fieldset>}
    <div className={styles.fields}>
      <Field label="Количество топлива, л" error={errors.liters?.message} icon={<Fuel size={18} />}>
        {(props) => <input {...props} {...register('liters')} inputMode="decimal" placeholder="42,30" required />}
      </Field>
      <Field label="Цена за литр, ₽" error={errors.pricePerLiter?.message} icon={<Coins size={18} />}>
        {(props) => <input {...props} {...register('pricePerLiter')} inputMode="decimal" placeholder="77,60" required />}
      </Field>
    </div>
    <Field label="Пройденное расстояние, км" error={errors.distanceKm?.message} icon={<Route size={18} />}>
      {(props) => <input {...props} {...register('distanceKm')} inputMode="decimal" placeholder="Например, 360,5" required />}
    </Field>
    {extraSection && <fieldset className={styles.extraFields} disabled={busy}>
      {extraSection}
    </fieldset>}
    {message && <p className={styles.error} role="alert">{message}</p>}
    {warning && <div className={styles.warning} role="alert">
      <p><AlertTriangle size={18} aria-hidden="true" />Новая дата меняет порядок ранее сохранённых показаний одометра.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => setPendingMileage(undefined)}>Проверить дату</button>
        <button type="button" className={styles.primary} disabled={busy} onClick={confirmMileageChange}>Подтвердить дату</button>
      </div>
    </div>}
    <Submit saving={busy} disabled={warning || (Boolean(record) && !formState.isDirty && !hasExtraChanges)}>
      {record ? 'Сохранить изменения' : 'Сохранить заправку'}
    </Submit>
  </form>;
}
