'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  adminMileageSchema, type AdminMileageInput, type AdminMileageRecordDto, type AdminOwnershipDto,
} from '@/entities/admin';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { Field, Submit } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';

type MileageFormModalProps = {
  open: boolean;
  autoId: string;
  ownerships: AdminOwnershipDto[];
  defaultOwnershipId: string;
  record: AdminMileageRecordDto | null;
  today: string;
  onClose: () => void;
  onSaved: (message: string) => void;
};

const fieldNames = ['ownershipId', 'recordedAt', 'mileage', 'note'] as const;

function MileageForm({
  autoId,
  ownerships,
  defaultOwnershipId,
  record,
  today,
  onClose,
  onSaved,
}: Omit<MileageFormModalProps, 'open'>) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AdminMileageInput>({
    resolver: zodResolver(adminMileageSchema, undefined, { raw: true }),
    defaultValues: record ? {
      ownershipId: record.ownershipId,
      recordedAt: record.recordedAt,
      mileage: record.mileage.toString(),
      note: record.note ?? '',
    } : {
      ownershipId: defaultOwnershipId || ownerships[0]?.id || '',
      recordedAt: today,
      mileage: '',
      note: '',
    },
  });

  async function onSubmit(values: AdminMileageInput) {
    setServerError(null);
    try {
      const url = record
        ? `/api/admin/autos/${encodeURIComponent(autoId)}/mileage/${encodeURIComponent(record.id)}`
        : `/api/admin/autos/${encodeURIComponent(autoId)}/mileage`;
      await sendJson(url, record ? 'PATCH' : 'POST', values);
      onSaved(record ? 'Показание пробега обновлено.' : 'Показание пробега добавлено.');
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
        <Field label="Дата показания" error={errors.recordedAt?.message}>
          {(props) => <input {...props} type="date" {...register('recordedAt')} />}
        </Field>
        <Field label="Пробег, км" error={errors.mileage?.message}>
          {(props) => <input {...props} type="text" inputMode="numeric" {...register('mileage')} />}
        </Field>
      </div>

      <Field label="Примечание" error={errors.note?.message}>
        {(props) => <textarea {...props} rows={2} {...register('note')} />}
      </Field>

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <Submit saving={isSubmitting} savingLabel="Сохранение…">
          {record ? 'Сохранить пробег' : 'Добавить пробег'}
        </Submit>
      </div>
    </form>
  );
}

export function MileageFormModal({ open, ...rest }: MileageFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={rest.onClose}
      title={rest.record ? 'Редактировать пробег' : 'Новое показание пробега'}
      sheet
    >
      {open && <MileageForm key={rest.record?.id ?? 'new'} {...rest} />}
    </Modal>
  );
}
