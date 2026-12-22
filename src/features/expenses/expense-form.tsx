'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Coins, Tag } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { expenseCategoryIds, expenseCategoryNames, expenseSchema, type ExpenseCategoryId, type ExpenseDto, type ExpenseInput } from '@/entities/expense';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';
import { formatPriceInput } from '@/shared/lib/ruble-amount';
import { DatePicker } from '@/shared/ui/date-picker';
import { Field, Submit } from '@/shared/ui/form-field';

import styles from './expense-form.module.css';

const manualCategoryIds = expenseCategoryIds.filter((id) => id !== 'fuel');

type ExpenseFormProps = {
  apiUrl: string;
  successUrl: string;
  today: string;
  startedAt: string;
  initialCategory?: ExpenseCategoryId;
  record?: ExpenseDto;
  extraSection?: ReactNode;
  hasExtraChanges?: boolean;
  onSaveExtra?: () => Promise<void>;
};

export function ExpenseForm({
  apiUrl, successUrl, today, startedAt, initialCategory, record, extraSection, hasExtraChanges = false, onSaveExtra,
}: ExpenseFormProps) {
  const router = useRouter();
  const requestId = useRef<string | null>(null);
  const submitting = useRef(false);
  const currentVersion = useRef(record?.version ?? 1);
  const [leaving, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const { control, register, handleSubmit, reset, setError, clearErrors, formState } = useForm<ExpenseInput>({
    resolver: zodResolver(expenseSchema, undefined, { raw: true }),
    defaultValues: {
      categoryId: record?.categoryId ?? (initialCategory && initialCategory !== 'fuel' ? initialCategory : 'other'),
      title: record?.title ?? '',
      amount: formatPriceInput(record?.amount ?? null).replace('.', ','),
      expenseDate: record?.expenseDate ?? today,
      description: record?.description ?? '',
    },
  });
  const { errors, isDirty, isSubmitting } = formState;

  async function onSubmit(values: ExpenseInput) {
    if (submitting.current) return;
    if (record && !isDirty && !hasExtraChanges) return;
    submitting.current = true;
    setMessage('');
    clearErrors();

    try {
      await trackRequestLoading(async () => {
        if (record) {
          if (isDirty) {
            await sendJson(apiUrl, 'PATCH', { ...values, version: currentVersion.current });
            currentVersion.current += 1;
            reset(values);
          }
          if (hasExtraChanges && onSaveExtra) {
            await onSaveExtra();
          }
        } else {
          requestId.current ??= crypto.randomUUID();
          await sendJson(apiUrl, 'POST', { ...values, requestId: requestId.current });
        }
        startNavigationLoading(successUrl);
        startTransition(() => {
          router.replace(successUrl);
          router.refresh();
        });
      });
    } catch (error) {
      submitting.current = false;
      setMessage(applyRequestError(error, ['categoryId', 'title', 'amount', 'expenseDate', 'description'], setError));
      return;
    }
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    void handleSubmit(onSubmit)(event);
  }

  return <form className={styles.form} noValidate onSubmit={submitForm}>
    <Field label="Категория" error={errors.categoryId?.message} icon={<Tag size={18} />}>
      {(props) => <select {...props} {...register('categoryId')} required>
        {manualCategoryIds.map((id) => <option key={id} value={id}>{expenseCategoryNames[id]}</option>)}
      </select>}
    </Field>
    <Field label="Название" error={errors.title?.message}>
      {(props) => <input {...props} {...register('title')} maxLength={150} placeholder="Например, мойка автомобиля" required />}
    </Field>
    <div className={styles.fields}>
      <Field label="Сумма, ₽" error={errors.amount?.message} icon={<Coins size={18} />}>
        {(props) => <input {...props} {...register('amount')} inputMode="decimal" placeholder="0,00" required />}
      </Field>
      <Controller control={control} name="expenseDate" render={({ field, fieldState }) => (
        <Field label="Дата расхода" error={fieldState.error?.message}>
          {(props) => <DatePicker {...props} {...field} label="Дата расхода" min={startedAt} max={today} required />}
        </Field>
      )} />
    </div>
    <Field label="Комментарий" error={errors.description?.message}>
      {(props) => <textarea {...props} {...register('description')} maxLength={500} rows={3} placeholder="По желанию" />}
    </Field>
    {extraSection && <fieldset className={styles.extraFields} disabled={isSubmitting || leaving}>
      {extraSection}
    </fieldset>}
    {message && <p className={styles.error} role="alert">{message}</p>}
    <Submit saving={isSubmitting || leaving} disabled={Boolean(record) && !isDirty && !hasExtraChanges}>
      {record ? 'Сохранить изменения' : 'Сохранить расход'}
    </Submit>
  </form>;
}
