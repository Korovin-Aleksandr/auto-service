'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
  adminOwnershipSchema, type AdminAutoDetailDto, type AdminOwnershipDto, type AdminOwnershipInput,
} from '@/entities/admin';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { formatPriceInput } from '@/shared/lib/ruble-amount';
import { Field, Submit } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';
import type { AdminUserOption } from './create-auto-modal';

type OwnershipFormModalProps = {
  open: boolean;
  autoId: string;
  ownership: AdminOwnershipDto | null;
  users: AdminUserOption[];
  today: string;
  onClose: () => void;
  onSaved: (updated: AdminAutoDetailDto, message: string) => void;
};

const fieldNames = [
  'userId', 'licensePlate', 'status', 'startedAt', 'endedAt',
  'purchaseMileage', 'saleMileage', 'purchasePrice', 'salePrice',
  'nickname', 'description', 'isPrimary', 'ratingEnabled',
] as const;

function OwnershipForm({
  autoId,
  ownership,
  users,
  today,
  onClose,
  onSaved,
}: Omit<OwnershipFormModalProps, 'open'>) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, control, setValue, getValues, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AdminOwnershipInput>({
    resolver: zodResolver(adminOwnershipSchema, undefined, { raw: true }),
    defaultValues: ownership ? {
      userId: ownership.userId,
      licensePlate: ownership.licensePlate,
      status: ownership.status,
      startedAt: ownership.startedAt,
      endedAt: ownership.endedAt ?? '',
      purchaseMileage: ownership.purchaseMileage?.toString() ?? '',
      saleMileage: ownership.saleMileage?.toString() ?? '',
      purchasePrice: formatPriceInput(ownership.purchasePrice),
      salePrice: formatPriceInput(ownership.salePrice),
      nickname: ownership.nickname ?? '',
      description: ownership.description ?? '',
      isPrimary: ownership.isPrimary,
      ratingEnabled: ownership.ratingEnabled,
    } : {
      userId: users[0]?.id ?? '',
      licensePlate: '',
      status: 'active',
      startedAt: today,
      endedAt: '',
      purchaseMileage: '',
      saleMileage: '',
      purchasePrice: '',
      salePrice: '',
      nickname: '',
      description: '',
      isPrimary: false,
      ratingEnabled: false,
    },
  });

  const status = useWatch({ control, name: 'status' });

  async function onSubmit(values: AdminOwnershipInput) {
    setServerError(null);
    try {
      const url = ownership
        ? `/api/admin/autos/${encodeURIComponent(autoId)}/ownerships/${encodeURIComponent(ownership.id)}`
        : `/api/admin/autos/${encodeURIComponent(autoId)}/ownerships`;
      const result = await sendJson(url, ownership ? 'PATCH' : 'POST', values) as { auto: AdminAutoDetailDto };
      onSaved(result.auto, ownership ? 'Период владения обновлён.' : 'Период владения добавлен.');
      onClose();
    } catch (error) {
      setServerError(applyRequestError(error, fieldNames, setError));
    }
  }

  const statusField = register('status');

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverError && <p className={styles.errorBox} role="alert">{serverError}</p>}

      <Field label="Владелец периода" error={errors.userId?.message}>
        {(props) => (
          <select {...props} {...register('userId')}>
            <option value="">Выберите пользователя</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email}){u.frozenAt ? ' [заморожен]' : ''}
              </option>
            ))}
          </select>
        )}
      </Field>

      <div className={styles.gridTwo}>
        <Field label="Гос. номер" error={errors.licensePlate?.message}>
          {(props) => <input {...props} type="text" placeholder="А123ВС77" {...register('licensePlate')} />}
        </Field>
        <Field label="Статус владения" error={errors.status?.message}>
          {(props) => (
            <select
              {...props}
              {...statusField}
              onChange={(event) => {
                statusField.onChange(event);
                const nextStatus = event.target.value;
                if (nextStatus === 'active') {
                  setValue('endedAt', '');
                  setValue('saleMileage', '');
                  setValue('salePrice', '');
                } else {
                  setValue('isPrimary', false);
                  setValue('ratingEnabled', false);
                  if (!getValues('endedAt')) {
                    setValue('endedAt', today);
                  }
                }
              }}
            >
              <option value="active">Активное</option>
              <option value="ended">Завершённое (архив)</option>
            </select>
          )}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Дата начала владения" error={errors.startedAt?.message}>
          {(props) => <input {...props} type="date" {...register('startedAt')} />}
        </Field>
        {status === 'ended' && (
          <Field label="Дата окончания владения" error={errors.endedAt?.message}>
            {(props) => <input {...props} type="date" {...register('endedAt')} />}
          </Field>
        )}
      </div>

      <div className={styles.gridTwo}>
        <Field label="Пробег при покупке, км" error={errors.purchaseMileage?.message}>
          {(props) => <input {...props} type="text" inputMode="numeric" {...register('purchaseMileage')} />}
        </Field>
        <Field label="Цена покупки, ₽" error={errors.purchasePrice?.message}>
          {(props) => <input {...props} type="text" inputMode="decimal" {...register('purchasePrice')} />}
        </Field>
      </div>

      {status === 'ended' && (
        <div className={styles.gridTwo}>
          <Field label="Пробег при продаже, км" error={errors.saleMileage?.message}>
            {(props) => <input {...props} type="text" inputMode="numeric" {...register('saleMileage')} />}
          </Field>
          <Field label="Цена продажи, ₽" error={errors.salePrice?.message}>
            {(props) => <input {...props} type="text" inputMode="decimal" {...register('salePrice')} />}
          </Field>
        </div>
      )}

      <Field label="Название в гараже" error={errors.nickname?.message}>
        {(props) => <input {...props} type="text" {...register('nickname')} />}
      </Field>

      <Field label="Описание / заметка" error={errors.description?.message}>
        {(props) => <textarea {...props} rows={2} {...register('description')} />}
      </Field>

      {status === 'active' && (
        <div className={styles.gridTwo}>
          <label className={styles.checkboxRow}>
            <input type="checkbox" {...register('isPrimary')} />
            <span>Основной автомобиль владельца</span>
          </label>
          <label className={styles.checkboxRow}>
            <input type="checkbox" {...register('ratingEnabled')} />
            <span>Участвует в рейтинге</span>
          </label>
        </div>
      )}

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <Submit saving={isSubmitting} savingLabel="Сохранение…">
          {ownership ? 'Сохранить период' : 'Добавить период'}
        </Submit>
      </div>
    </form>
  );
}

export function OwnershipFormModal({ open, ...rest }: OwnershipFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={rest.onClose}
      title={rest.ownership ? 'Редактировать период владения' : 'Новый период владения'}
      sheet
      wide
    >
      {open && <OwnershipForm key={rest.ownership?.id ?? 'new'} {...rest} />}
    </Modal>
  );
}
