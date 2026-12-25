'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { adminFreezeUserSchema, type AdminFreezeUserInput, type AdminUserDto } from '@/entities/admin';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { Field } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';

type FreezeUserModalProps = {
  user: AdminUserDto | null;
  onClose: () => void;
  onFrozen: (message: string) => void;
};

const fields = ['reason'] as const;

function FreezeForm({ user, onClose, onFrozen }: {
  user: AdminUserDto;
  onClose: () => void;
  onFrozen: (message: string) => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AdminFreezeUserInput>({
    resolver: zodResolver(adminFreezeUserSchema),
    defaultValues: { reason: '' },
  });

  async function onSubmit(values: AdminFreezeUserInput) {
    setServerError(null);
    try {
      await sendJson(`/api/admin/users/${encodeURIComponent(user.id)}/freeze`, 'POST', values);
      onFrozen(`Аккаунт ${user.email} заморожен, все сессии завершены.`);
      onClose();
    } catch (error) {
      setServerError(applyRequestError(error, fields, setError));
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverError && <p className={styles.errorBox} role="alert">{serverError}</p>}

      <div className={styles.warningBox}>
        <strong>Заморозка аккаунта {user.email}</strong>
        <span>Пользователь сразу потеряет доступ к личному кабинету, все его активные сессии будут завершены, а повторный вход заблокирован до разморозки.</span>
      </div>

      <Field label="Причина заморозки (сохранится в аудите)" error={errors.reason?.message}>
        {(props) => (
          <textarea
            {...props}
            rows={3}
            placeholder="Например: подозрительная активность или запрос владельца"
            {...register('reason')}
          />
        )}
      </Field>

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <button type="submit" className={styles.dangerButton} disabled={isSubmitting}>
          {isSubmitting ? 'Заморозка…' : 'Заморозить аккаунт'}
        </button>
      </div>
    </form>
  );
}

export function FreezeUserModal({ user, onClose, onFrozen }: FreezeUserModalProps) {
  return (
    <Modal open={Boolean(user)} onClose={onClose} title="Заморозить профиль" sheet>
      {user && <FreezeForm key={user.id} user={user} onClose={onClose} onFrozen={onFrozen} />}
    </Modal>
  );
}
