'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  adminExpenseSchema, type AdminExpenseDto, type AdminExpenseInput, type AdminOwnershipDto,
} from '@/entities/admin';
import { expenseCategoryIds, expenseCategoryNames } from '@/entities/expense';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { formatPriceInput } from '@/shared/lib/ruble-amount';
import { Field, Submit } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';

type ExpenseFormModalProps = {
  open: boolean;
  autoId: string;
  ownerships: AdminOwnershipDto[];
  defaultOwnershipId: string;
  expense: AdminExpenseDto | null;
  today: string;
  onClose: () => void;
  onSaved: (message: string) => void;
};

const fieldNames = ['ownershipId', 'categoryId', 'title', 'description', 'amount', 'expenseDate'] as const;
const manualCategories = expenseCategoryIds.filter((id) => id !== 'fuel');

function ExpenseForm({
  autoId,
  ownerships,
  defaultOwnershipId,
  expense,
  today,
  onClose,
  onSaved,
}: Omit<ExpenseFormModalProps, 'open'>) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AdminExpenseInput>({
    resolver: zodResolver(adminExpenseSchema, undefined, { raw: true }),
    defaultValues: expense ? {
      ownershipId: expense.ownershipId,
      categoryId: expense.categoryId,
      title: expense.title,
      description: expense.description ?? '',
      amount: formatPriceInput(expense.amount),
      expenseDate: expense.expenseDate,
    } : {
      ownershipId: defaultOwnershipId || ownerships[0]?.id || '',
      categoryId: 'insurance',
      title: '',
      description: '',
      amount: '',
      expenseDate: today,
    },
  });

  async function onSubmit(values: AdminExpenseInput) {
    setServerError(null);
    try {
      const url = expense
        ? `/api/admin/autos/${encodeURIComponent(autoId)}/expenses/${encodeURIComponent(expense.id)}`
        : `/api/admin/autos/${encodeURIComponent(autoId)}/expenses`;
      await sendJson(url, expense ? 'PATCH' : 'POST', values);
      onSaved(expense ? `Расход «${values.title.trim()}» обновлён.` : `Расход «${values.title.trim()}» добавлен.`);
      onClose();
    } catch (error) {
      setServerError(applyRequestError(error, fieldNames, setError));
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverError && <p className={styles.errorBox} role="alert">{serverError}</p>}

      {!expense && (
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
              {manualCategories.map((id) => <option key={id} value={id}>{expenseCategoryNames[id]}</option>)}
            </select>
          )}
        </Field>
        <Field label="Дата расхода" error={errors.expenseDate?.message}>
          {(props) => <input {...props} type="date" {...register('expenseDate')} />}
        </Field>
      </div>

      <Field label="Название" error={errors.title?.message}>
        {(props) => <input {...props} type="text" placeholder="Полис ОСАГО" {...register('title')} />}
      </Field>

      <Field label="Сумма, ₽" error={errors.amount?.message}>
        {(props) => <input {...props} type="text" inputMode="decimal" placeholder="8500" {...register('amount')} />}
      </Field>

      <Field label="Описание" error={errors.description?.message}>
        {(props) => <textarea {...props} rows={2} {...register('description')} />}
      </Field>

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <Submit saving={isSubmitting} savingLabel="Сохранение…">
          {expense ? 'Сохранить расход' : 'Добавить расход'}
        </Submit>
      </div>
    </form>
  );
}

export function ExpenseFormModal({ open, ...rest }: ExpenseFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={rest.onClose}
      title={rest.expense ? 'Редактировать расход' : 'Новый ручной расход'}
      sheet
    >
      {open && <ExpenseForm key={rest.expense?.id ?? 'new'} {...rest} />}
    </Modal>
  );
}
