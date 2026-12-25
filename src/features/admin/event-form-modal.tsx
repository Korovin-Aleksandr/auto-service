'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';

import {
  adminEventSchema, type AdminEventDto, type AdminEventInput, type AdminOwnershipDto,
} from '@/entities/admin';
import {
  eventCategories, eventItemTypes, executionTypes,
  type EventCategoryId, type EventItemType, type ExecutionType,
} from '@/entities/auto-event';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { formatPriceInput } from '@/shared/lib/ruble-amount';
import { Field, Submit } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';

type EventFormModalProps = {
  open: boolean;
  autoId: string;
  ownerships: AdminOwnershipDto[];
  defaultOwnershipId: string;
  event: AdminEventDto | null;
  today: string;
  onClose: () => void;
  onSaved: (message: string) => void;
};

const fieldNames = [
  'ownershipId', 'categoryId', 'title', 'description', 'eventDate',
  'mileage', 'workCost', 'executionType', 'serviceCenterName',
] as const;

const categoryEntries = Object.entries(eventCategories) as [EventCategoryId, string][];
const executionEntries = Object.entries(executionTypes) as [ExecutionType, string][];
const itemTypeEntries = Object.entries(eventItemTypes) as [EventItemType, string][];

function EventForm({
  autoId,
  ownerships,
  defaultOwnershipId,
  event,
  today,
  onClose,
  onSaved,
}: Omit<EventFormModalProps, 'open'>) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, control, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AdminEventInput>({
    resolver: zodResolver(adminEventSchema, undefined, { raw: true }),
    defaultValues: event ? {
      ownershipId: event.ownershipId,
      categoryId: event.categoryId,
      title: event.title,
      description: event.description ?? '',
      eventDate: event.eventDate,
      mileage: event.mileage?.toString() ?? '',
      workCost: formatPriceInput(event.workCost),
      executionType: event.executionType,
      serviceCenterName: event.serviceCenterName ?? '',
      items: event.items.map((item) => ({
        itemId: item.itemId,
        type: item.type,
        name: item.name,
        manufacturer: item.manufacturer ?? '',
        partNumber: item.partNumber ?? '',
        quantity: item.quantity ? item.quantity.replace(/\.?0+$/, '') : '',
        description: item.description ?? '',
      })),
    } : {
      ownershipId: defaultOwnershipId || ownerships[0]?.id || '',
      categoryId: 'maintenance',
      title: '',
      description: '',
      eventDate: today,
      mileage: '',
      workCost: '',
      executionType: 'unspecified',
      serviceCenterName: '',
      items: [],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  async function onSubmit(values: AdminEventInput) {
    setServerError(null);
    try {
      const url = event
        ? `/api/admin/autos/${encodeURIComponent(autoId)}/events/${encodeURIComponent(event.id)}`
        : `/api/admin/autos/${encodeURIComponent(autoId)}/events`;
      await sendJson(url, event ? 'PATCH' : 'POST', values);
      onSaved(event ? `Событие «${values.title.trim()}» обновлено.` : `Событие «${values.title.trim()}» добавлено.`);
      onClose();
    } catch (error) {
      setServerError(applyRequestError(error, fieldNames, setError));
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverError && <p className={styles.errorBox} role="alert">{serverError}</p>}

      {!event && (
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
        <Field label="Категория" error={errors.categoryId?.message}>
          {(props) => (
            <select {...props} {...register('categoryId')}>
              {categoryEntries.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          )}
        </Field>
        <Field label="Дата события" error={errors.eventDate?.message}>
          {(props) => <input {...props} type="date" {...register('eventDate')} />}
        </Field>
      </div>

      <Field label="Название" error={errors.title?.message}>
        {(props) => <input {...props} type="text" placeholder="Замена масла и фильтров" {...register('title')} />}
      </Field>

      <div className={styles.gridTwo}>
        <Field label="Стоимость работ, ₽" error={errors.workCost?.message}>
          {(props) => <input {...props} type="text" inputMode="decimal" placeholder="12500" {...register('workCost')} />}
        </Field>
        <Field label="Пробег, км" error={errors.mileage?.message}>
          {(props) => <input {...props} type="text" inputMode="numeric" {...register('mileage')} />}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Способ выполнения" error={errors.executionType?.message}>
          {(props) => (
            <select {...props} {...register('executionType')}>
              {executionEntries.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          )}
        </Field>
        <Field label="Сервис / СТО" error={errors.serviceCenterName?.message}>
          {(props) => <input {...props} type="text" {...register('serviceCenterName')} />}
        </Field>
      </div>

      <Field label="Описание" error={errors.description?.message}>
        {(props) => <textarea {...props} rows={2} {...register('description')} />}
      </Field>

      <p className={styles.sectionTitle}>Позиции (работы, запчасти, материалы)</p>

      {fields.map((fieldItem, index) => {
        const itemErrors = errors.items?.[index];
        return (
          <div key={fieldItem.id} className={styles.itemCard}>
            <div className={styles.itemCardHeader}>
              <span>Позиция #{index + 1}</span>
              <button type="button" className={styles.removeItemButton} onClick={() => remove(index)}>
                Удалить
              </button>
            </div>
            <div className={styles.gridTwo}>
              <Field label="Тип" error={itemErrors?.type?.message}>
                {(props) => (
                  <select {...props} {...register(`items.${index}.type`)}>
                    {itemTypeEntries.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Название" error={itemErrors?.name?.message}>
                {(props) => <input {...props} type="text" {...register(`items.${index}.name`)} />}
              </Field>
            </div>
            <div className={styles.gridTwo}>
              <Field label="Производитель" error={itemErrors?.manufacturer?.message}>
                {(props) => <input {...props} type="text" {...register(`items.${index}.manufacturer`)} />}
              </Field>
              <Field label="Артикул" error={itemErrors?.partNumber?.message}>
                {(props) => <input {...props} type="text" {...register(`items.${index}.partNumber`)} />}
              </Field>
            </div>
            <div className={styles.gridTwo}>
              <Field label="Количество" error={itemErrors?.quantity?.message}>
                {(props) => <input {...props} type="text" inputMode="decimal" {...register(`items.${index}.quantity`)} />}
              </Field>
              <Field label="Комментарий" error={itemErrors?.description?.message}>
                {(props) => <input {...props} type="text" {...register(`items.${index}.description`)} />}
              </Field>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        className={styles.inlineAddButton}
        onClick={() => append({
          type: 'part',
          name: '',
          manufacturer: '',
          partNumber: '',
          quantity: '',
          description: '',
        })}
      >
        <Plus size={15} aria-hidden="true" />
        Добавить позицию
      </button>

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <Submit saving={isSubmitting} savingLabel="Сохранение…">
          {event ? 'Сохранить событие' : 'Добавить событие'}
        </Submit>
      </div>
    </form>
  );
}

export function EventFormModal({ open, ...rest }: EventFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={rest.onClose}
      title={rest.event ? 'Редактировать событие' : 'Новое событие'}
      sheet
      wide
    >
      {open && <EventForm key={rest.event?.id ?? 'new'} {...rest} />}
    </Modal>
  );
}
