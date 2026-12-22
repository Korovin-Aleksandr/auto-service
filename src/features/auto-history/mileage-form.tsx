'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Gauge } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';

import { mileageSchema, type MileageInput, type MileageReading } from '@/entities/mileage';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';
import { Field, Submit } from '@/shared/ui/form-field';

import { HistoryDate, MileageConfirmation, mileageConflict } from './form-parts';
import styles from './history-form.module.css';

type MileageFormProps = {
  autoId: string;
  ownershipId: string;
  today: string;
  startedAt: string;
  returnUrl: string;
  record?: MileageReading;
};

export function MileageForm({ autoId, ownershipId, today, startedAt, returnUrl, record }: MileageFormProps) {
  const router = useRouter();
  const requestId = useRef<string | null>(null);
  const submitting = useRef(false);
  const [leaving, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState('');
  const { control, register, handleSubmit, setError, clearErrors, formState } = useForm<MileageInput>({
    resolver: zodResolver(mileageSchema, undefined, { raw: true }),
    defaultValues: {
      recordedAt: record?.recordedAt ?? today,
      mileage: record?.mileage.toString() ?? '',
      note: record?.note ?? '',
    },
  });
  const errors = formState.errors;
  const busy = formState.isSubmitting || leaving;

  async function save(values: MileageInput, confirmed: boolean) {
    if (submitting.current) return;
    if (record && !formState.isDirty) return;
    submitting.current = true;
    setMessage('');
    const reading = values.recordedAt + '/' + values.mileage;
    const confirmMileage = confirmed && conflict === reading;
    setConflict('');
    clearErrors();
    try {
      await trackRequestLoading(async () => {
        const base = `/api/autos/${autoId}/mileage`;
        const query = `?ownershipId=${ownershipId}`;
        if (record) {
          await sendJson(`${base}/${record.id}${query}`, 'PATCH', { ...values, version: record.version, confirmMileage });
        } else {
          requestId.current ??= crypto.randomUUID();
          await sendJson(base + query, 'POST', { ...values, requestId: requestId.current, confirmMileage });
        }
        startNavigationLoading(returnUrl);
        startTransition(() => {
          router.replace(returnUrl);
          router.refresh();
        });
      });
    } catch (error) {
      submitting.current = false;
      if (mileageConflict(error)) setConflict(reading);
      else setMessage(applyRequestError(error, ['recordedAt', 'mileage', 'note'], setError));
    }
  }

  function onSubmit(values: MileageInput) {
    return save(values, false);
  }

  function onConfirm(values: MileageInput) {
    return save(values, true);
  }

  function submitForm(submission: FormEvent<HTMLFormElement>) {
    void handleSubmit(onSubmit)(submission);
  }

  function confirmReading() {
    void handleSubmit(onConfirm)();
  }

  return <form className={styles.form} noValidate onSubmit={submitForm}>
    <HistoryDate control={control} name="recordedAt" label="Дата показания" min={startedAt} today={today} />
    <Field label="Одометр, км" icon={<Gauge size={18} />} error={errors.mileage?.message}>
      {(props) => <input {...props} {...register('mileage')} inputMode="numeric" required placeholder="Например, 126800" />}
    </Field>
    <Field label="Пояснение" error={errors.note?.message}>
      {(props) => <textarea {...props} {...register('note')} maxLength={500} rows={3} placeholder="По желанию" />}
    </Field>
    {message && <p className={styles.error} role="alert">{message}</p>}
    {conflict && <MileageConfirmation saving={busy} onConfirm={confirmReading} />}
    <Submit saving={busy} disabled={Boolean(record) && !formState.isDirty}>
      {record ? 'Сохранить изменения' : 'Сохранить показание'}
    </Submit>
  </form>;
}
