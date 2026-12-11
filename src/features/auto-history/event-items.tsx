'use client';

import { Package, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useFormState, type UseFormReturn } from 'react-hook-form';

import { eventItemTypes, type EventInput } from '@/entities/auto-event';
import { Field } from '@/shared/ui/form-field';

import styles from './history-form.module.css';

type EventItemsProps = Pick<UseFormReturn<EventInput>, 'control' | 'register'> & {
  error?: string;
};

export function EventItems({ control, register, error }: EventItemsProps) {
  const { errors } = useFormState({ control, name: 'items' });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const [open, setOpen] = useState(fields.length > 0);

  function addItem() {
    setOpen(true);
    append({ type: 'work', name: '', manufacturer: '', partNumber: '', quantity: '', description: '' });
  }

  return <details className={styles.section} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className={styles.summary}>
      <Package size={18} aria-hidden="true" /> Работы и запчасти
      {!!fields.length && <span className={styles.count}>{fields.length}</span>}
    </summary>
    <div className={styles.sectionBody}>
      {fields.map((field, index) => <fieldset className={styles.item} key={field.id}>
        <legend>Позиция {index + 1}</legend>
        <Field label="Тип позиции" error={errors.items?.[index]?.type?.message}>
          {(props) => <select {...props} {...register(`items.${index}.type`)}>
            {Object.entries(eventItemTypes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>}
        </Field>
        <Field label="Название" error={errors.items?.[index]?.name?.message}>
          {(props) => <input {...props} {...register(`items.${index}.name`)} required maxLength={150} />}
        </Field>
        <div className={styles.columns}>
          <Field label="Производитель" error={errors.items?.[index]?.manufacturer?.message}>
            {(props) => <input {...props} {...register(`items.${index}.manufacturer`)} maxLength={120} />}
          </Field>
          <Field label="Артикул" error={errors.items?.[index]?.partNumber?.message}>
            {(props) => <input {...props} {...register(`items.${index}.partNumber`)} maxLength={80} />}
          </Field>
        </div>
        <Field label="Количество" error={errors.items?.[index]?.quantity?.message}>
          {(props) => <input {...props} {...register(`items.${index}.quantity`)} inputMode="decimal" />}
        </Field>
        <Field label="Комментарий" error={errors.items?.[index]?.description?.message}>
          {(props) => <textarea {...props} {...register(`items.${index}.description`)} rows={2} maxLength={500} />}
        </Field>
        <button type="button" className={styles.removeItem} onClick={() => remove(index)}>
          <Trash2 size={16} aria-hidden="true" /> Убрать позицию {index + 1}
        </button>
      </fieldset>)}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button type="button" className={styles.secondary} onClick={addItem} disabled={fields.length >= 50}>
        <Plus size={18} aria-hidden="true" /> Добавить позицию
      </button>
    </div>
  </details>;
}
