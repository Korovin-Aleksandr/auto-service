'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CarFront, Gauge, Ellipsis, SlidersHorizontal, Wallet, Wrench } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import {
  eventCategories, eventSchema, eventUrl, executionTypes, mainEventCategories, type EventDetails, type EventInput,
} from '@/entities/auto-event';
import { applyRequestError } from '@/shared/lib/form-errors';
import { withQueryParam } from '@/shared/lib/local-href';
import { sendJson } from '@/shared/lib/json-request';
import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';
import { formatPriceInput } from '@/shared/lib/ruble-amount';
import { Field, Submit } from '@/shared/ui/form-field';

import { EventItems } from './event-items';
import { HistoryDate, MileageConfirmation, mileageConflict } from './form-parts';
import styles from './history-form.module.css';

const eventIdResponse = z.object({ id: z.uuid() });

const quickCategories = [
  { id: 'maintenance', label: 'Обслуживание', icon: Wrench },
  { id: 'repair', label: 'Ремонт', icon: CarFront },
  { id: 'tuning', label: 'Тюнинг', icon: SlidersHorizontal },
  { id: 'other', label: 'Прочее', icon: Ellipsis },
] as const;

const errorFields = [
  'categoryId', 'title', 'eventDate', 'mileage', 'description',
  'executionType', 'serviceCenterName', 'items', 'workCost',
] as const;

type EventFormProps = {
  autoId: string;
  ownershipId: string;
  today: string;
  startedAt: string;
  event?: EventDetails;
  returnTo?: string;
  extraSection?: ReactNode;
  hasExtraChanges?: boolean;
  onSaveExtra?: () => Promise<void>;
};

export function EventForm({
  autoId, ownershipId, today, startedAt, event, returnTo, extraSection, hasExtraChanges = false, onSaveExtra,
}: EventFormProps) {
  const router = useRouter();
  const requestId = useRef<string | null>(null);
  const submitting = useRef(false);
  const currentVersion = useRef(event?.version ?? 1);
  const [leaving, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState('');
  const [showExecution, setShowExecution] = useState(
    Boolean(event?.serviceCenterName || (event?.executionType && event.executionType !== 'unspecified')),
  );
  const { control, register, handleSubmit, setError, clearErrors, reset, formState } = useForm<EventInput>({
    resolver: zodResolver(eventSchema, undefined, { raw: true }),
    defaultValues: {
      categoryId: event?.categoryId ?? 'maintenance',
      title: event?.title ?? '',
      eventDate: event?.eventDate ?? today,
      mileage: event?.mileage?.toString() ?? '',
      description: event?.description ?? '',
      workCost: formatPriceInput(event?.workCost ?? null),
      executionType: event?.executionType ?? 'unspecified',
      serviceCenterName: event?.serviceCenterName ?? '',
      items: event?.items.map((item) => ({
        ...item, manufacturer: item.manufacturer ?? '', partNumber: item.partNumber ?? '',
        quantity: item.quantity === null ? '' : String(Number(item.quantity)), description: item.description ?? '',
      })) ?? [],
    },
  });
  const errors = formState.errors;
  const busy = formState.isSubmitting || leaving;
  const description = useWatch({ control, name: 'description' }) ?? '';

  async function save(values: EventInput, confirmed: boolean) {
    if (submitting.current) return;
    if (event && !formState.isDirty && !hasExtraChanges) return;
    submitting.current = true;
    setMessage('');
    const reading = values.eventDate + '/' + values.mileage;
    const confirmMileage = confirmed && conflict === reading;
    setConflict('');
    clearErrors();
    try {
      await trackRequestLoading(async () => {
        const base = `/api/autos/${autoId}/events`;
        const query = `?ownershipId=${ownershipId}`;
        let id: string;
        if (event) {
          if (formState.isDirty) {
            await sendJson(`${base}/${event.id}${query}`, 'PATCH', {
              ...values, version: currentVersion.current, confirmMileage,
            });
            currentVersion.current += 1;
            reset(values);
          }
          if (hasExtraChanges && onSaveExtra) {
            await onSaveExtra();
          }
          id = event.id;
        } else {
          requestId.current ??= crypto.randomUUID();
          const result = await sendJson(base + query, 'POST', { ...values, requestId: requestId.current, confirmMileage });
          id = eventIdResponse.parse(result).id;
        }
        const targetHref = withQueryParam(eventUrl(autoId, ownershipId, '/' + id), 'returnTo', returnTo);
        startNavigationLoading(targetHref);
        startTransition(() => {
          router.replace(targetHref);
          router.refresh();
        });
      });
    } catch (error) {
      submitting.current = false;
      if (mileageConflict(error)) setConflict(reading);
      else setMessage(applyRequestError(error, errorFields, setError));
    }
  }

  function onSubmit(values: EventInput) {
    return save(values, false);
  }

  function onConfirm(values: EventInput) {
    return save(values, true);
  }

  function submitForm(submission: FormEvent<HTMLFormElement>) {
    void handleSubmit(onSubmit)(submission);
  }

  function confirmReading() {
    void handleSubmit(onConfirm)();
  }

  return <form className={styles.form} noValidate onSubmit={submitForm}>
    <Controller control={control} name="categoryId" render={({ field }) => {
      const more = !mainEventCategories.some((id) => id === field.value);
      return <div className={styles.categoryField}>
        <div className={styles.categories} role="group" aria-label="Категория записи">
          {quickCategories.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} aria-pressed={id === 'other' ? more : field.value === id}
              onClick={() => field.onChange(id)}>
              <Icon size={22} aria-hidden="true" />{label}
            </button>
          ))}
        </div>
        {more && <Field label="Категория" error={errors.categoryId?.message}>
          {(props) => <select {...props} {...field}>
            {Object.entries(eventCategories)
              .filter(([id]) => !mainEventCategories.some((main) => main === id))
              .map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select>}
        </Field>}
      </div>;
    }} />
    <Field label="Название работ" error={errors.title?.message}>
      {(props) => <input {...props} {...register('title')} maxLength={150} required placeholder="Например, замена масла" />}
    </Field>
    <HistoryDate control={control} name="eventDate" label="Дата" min={startedAt} today={today} />
    <Field label="Одометр, км" icon={<Gauge size={18} />} error={errors.mileage?.message}>
      {(props) => <input {...props} {...register('mileage')} inputMode="numeric" placeholder="По желанию" />}
    </Field>
    <div>
      <Field label="Описание" error={errors.description?.message}>
        {(props) => <textarea {...props} {...register('description')} maxLength={500} rows={3} placeholder="По желанию" />}
      </Field>
      <p className={styles.counter}>{description.length} / 500</p>
    </div>
    <EventItems control={control} register={register} error={errors.items?.message ?? errors.items?.root?.message} />
    <details
      className={styles.section}
      open={showExecution}
      onToggle={(toggleEvent) => setShowExecution(toggleEvent.currentTarget.open)}
    >
      <summary className={styles.summary}><Wrench size={18} aria-hidden="true" /> Где выполнены работы</summary>
      <div className={styles.sectionBody}>
        <Field label="Способ выполнения" error={errors.executionType?.message}>
          {(props) => <select {...props} {...register('executionType')}>
            {Object.entries(executionTypes).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select>}
        </Field>
        <Field label="Название сервиса" error={errors.serviceCenterName?.message}>
          {(props) => <input {...props} {...register('serviceCenterName')} maxLength={150} placeholder="По желанию" />}
        </Field>
      </div>
    </details>
    <Field label="Стоимость работ, ₽" icon={<Wallet size={18} />} error={errors.workCost?.message}>
      {(props) => <input {...props} {...register('workCost')} inputMode="decimal" placeholder="По желанию" />}
    </Field>
    {extraSection && <fieldset className={styles.extraFields} disabled={busy}>
      {extraSection}
    </fieldset>}
    {message && <p className={styles.error} role="alert">{message}</p>}
    {conflict && <MileageConfirmation saving={busy} onConfirm={confirmReading} />}
    <Submit saving={busy} disabled={Boolean(event) && !formState.isDirty && !hasExtraChanges}>
      {event ? 'Сохранить изменения' : 'Сохранить запись'}
    </Submit>
  </form>;
}
