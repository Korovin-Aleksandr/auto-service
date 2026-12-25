'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
  adminFuelSchema, formatMoscowDateTimeInput, type AdminFuelInput, type AdminFuelRecordDto,
  type AdminOwnershipDto,
} from '@/entities/admin';
import {
  calculateRefueling, calculateRefuelingCost, fuelTypeNames, gasolineGradeIds, type FuelType,
} from '@/entities/fuel';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { formatPriceInput, formatRubles, rubleAmountSchema } from '@/shared/lib/ruble-amount';
import { Field, Submit } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';

type FuelFormModalProps = {
  open: boolean;
  autoId: string;
  autoFuelType: string;
  ownerships: AdminOwnershipDto[];
  defaultOwnershipId: string;
  record: AdminFuelRecordDto | null;
  today: string;
  onClose: () => void;
  onSaved: (message: string) => void;
};

const fieldNames = [
  'ownershipId', 'refueledAt', 'fuelType', 'liters', 'pricePerLiter',
  'distanceKm', 'odometer', 'gasStation', 'description',
] as const;

function FuelForm({
  autoId,
  autoFuelType,
  ownerships,
  defaultOwnershipId,
  record,
  today,
  onClose,
  onSaved,
}: Omit<FuelFormModalProps, 'open'>) {
  const [serverError, setServerError] = useState<string | null>(null);
  const defaultFuel: FuelType = record?.fuelType ?? (autoFuelType === 'diesel' ? 'diesel' : 'ai95');
  const allowedFuelTypes: readonly FuelType[] = autoFuelType === 'diesel' ? ['diesel'] : gasolineGradeIds;
  const fuelOptions = record && !allowedFuelTypes.includes(record.fuelType)
    ? [...allowedFuelTypes, record.fuelType]
    : allowedFuelTypes;

  const { register, control, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AdminFuelInput>({
    resolver: zodResolver(adminFuelSchema, undefined, { raw: true }),
    defaultValues: record ? {
      ownershipId: record.ownershipId,
      refueledAt: formatMoscowDateTimeInput(record.refueledAt),
      fuelType: record.fuelType,
      liters: record.liters.replace(/\.?0+$/, ''),
      pricePerLiter: formatPriceInput(record.pricePerLiter),
      distanceKm: record.distanceKm ? record.distanceKm.replace(/\.?0+$/, '') : '',
      odometer: record.odometer?.toString() ?? '',
      gasStation: record.gasStation ?? '',
      description: record.description ?? '',
    } : {
      ownershipId: defaultOwnershipId || ownerships[0]?.id || '',
      refueledAt: `${today}T12:00`,
      fuelType: defaultFuel,
      liters: '',
      pricePerLiter: '',
      distanceKm: '',
      odometer: '',
      gasStation: '',
      description: '',
    },
  });

  const [litersVal, priceVal, distVal] = useWatch({
    control,
    name: ['liters', 'pricePerLiter', 'distanceKm'],
  });

  const parsedPrice = rubleAmountSchema.safeParse(priceVal ?? '');
  const priceKopecks = parsedPrice.success && parsedPrice.data !== null && parsedPrice.data > 0
    ? parsedPrice.data
    : null;
  const normLiters = (litersVal ?? '').trim().replace(',', '.');
  const normDist = (distVal ?? '').trim().replace(',', '.');
  const validLiters = /^\d+(?:\.\d{1,3})?$/.test(normLiters) && Number(normLiters) > 0;
  const validDist = /^\d+(?:\.\d)?$/.test(normDist) && Number(normDist) > 0 ? normDist : null;
  const previewAmount = priceKopecks !== null && validLiters
    ? calculateRefuelingCost(normLiters, priceKopecks)
    : null;
  const previewCalc = priceKopecks !== null && validLiters
    ? calculateRefueling({ liters: normLiters, pricePerLiter: priceKopecks, distanceKm: validDist })
    : null;

  async function onSubmit(values: AdminFuelInput) {
    setServerError(null);
    try {
      const url = record
        ? `/api/admin/autos/${encodeURIComponent(autoId)}/fuel/${encodeURIComponent(record.id)}`
        : `/api/admin/autos/${encodeURIComponent(autoId)}/fuel`;
      await sendJson(url, record ? 'PATCH' : 'POST', values);
      onSaved(record ? 'Заправка обновлена (связанный расход и пробег пересчитаны).' : 'Заправка добавлена.');
      onClose();
    } catch (error) {
      setServerError(applyRequestError(error, fieldNames, setError));
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverError && <p className={styles.errorBox} role="alert">{serverError}</p>}

      {!record && (
        <Field label="Период владения" error={errors.ownershipId?.message}>
          {(props) => (
            <select {...props} {...register('ownershipId')}>
              {ownerships.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.ownerName} · {o.licensePlate} ({o.startedAt}{o.endedAt ? ` — ${o.endedAt}` : ' — актив.'})
                </option>
              ))}
            </select>
          )}
        </Field>
      )}

      <div className={styles.gridTwo}>
        <Field label="Дата и время (МСК)" error={errors.refueledAt?.message}>
          {(props) => <input {...props} type="datetime-local" {...register('refueledAt')} />}
        </Field>
        <Field label="Топливо" error={errors.fuelType?.message}>
          {(props) => (
            <select {...props} {...register('fuelType')}>
              {fuelOptions.map((id) => <option key={id} value={id}>{fuelTypeNames[id]}</option>)}
            </select>
          )}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Литры" error={errors.liters?.message}>
          {(props) => <input {...props} type="text" inputMode="decimal" placeholder="45.5" {...register('liters')} />}
        </Field>
        <Field label="Цена за литр, ₽" error={errors.pricePerLiter?.message}>
          {(props) => <input {...props} type="text" inputMode="decimal" placeholder="62.50" {...register('pricePerLiter')} />}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Пройденное расстояние, км" error={errors.distanceKm?.message}>
          {(props) => <input {...props} type="text" inputMode="decimal" placeholder="480" {...register('distanceKm')} />}
        </Field>
        <Field label="Одометр (необязательно), км" error={errors.odometer?.message}>
          {(props) => <input {...props} type="text" inputMode="numeric" {...register('odometer')} />}
        </Field>
      </div>

      {previewAmount !== null && (
        <div className={styles.calcPreview}>
          <span>Итого: {formatRubles(previewAmount)}</span>
          {previewCalc && (
            <span>Расчётный расход: {previewCalc.estimatedConsumptionPer100Km.toFixed(1)} л/100 км</span>
          )}
        </div>
      )}

      <Field label="АЗС" error={errors.gasStation?.message}>
        {(props) => <input {...props} type="text" {...register('gasStation')} />}
      </Field>

      <Field label="Комментарий" error={errors.description?.message}>
        {(props) => <textarea {...props} rows={2} {...register('description')} />}
      </Field>

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <Submit saving={isSubmitting} savingLabel="Сохранение…">
          {record ? 'Сохранить заправку' : 'Добавить заправку'}
        </Submit>
      </div>
    </form>
  );
}

export function FuelFormModal({ open, ...rest }: FuelFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={rest.onClose}
      title={rest.record ? 'Редактировать заправку' : 'Новая заправка'}
      sheet
      wide
    >
      {open && <FuelForm key={rest.record?.id ?? 'new'} {...rest} />}
    </Modal>
  );
}
