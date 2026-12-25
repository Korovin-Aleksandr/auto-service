'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  adminCreateUserSchema, adminEditUserSchema, type AdminCreateUserInput, type AdminEditUserInput,
  type AdminUserDto,
} from '@/entities/admin';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { Field, Submit } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';

type UserFormModalProps = {
  open: boolean;
  user: AdminUserDto | null;
  currentAdminId: string;
  onClose: () => void;
  onSaved: (message: string) => void;
};

const createFields = ['name', 'email', 'password', 'role', 'emailVerified'] as const;
const editFields = ['name', 'email', 'role', 'emailVerified', 'newPassword'] as const;

function CreateUserForm({ onClose, onSaved }: { onClose: () => void; onSaved: (message: string) => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AdminCreateUserInput>({
    resolver: zodResolver(adminCreateUserSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      role: 'user',
      emailVerified: true,
    },
  });

  async function onSubmit(values: AdminCreateUserInput) {
    setServerError(null);
    try {
      await sendJson('/api/admin/users', 'POST', values);
      onSaved(`Пользователь ${values.email.trim().toLowerCase()} создан.`);
      onClose();
    } catch (error) {
      setServerError(applyRequestError(error, createFields, setError));
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverError && <p className={styles.errorBox} role="alert">{serverError}</p>}

      <Field label="Имя" error={errors.name?.message}>
        {(props) => <input {...props} type="text" autoComplete="off" {...register('name')} />}
      </Field>

      <Field label="Email" error={errors.email?.message}>
        {(props) => <input {...props} type="email" autoComplete="off" {...register('email')} />}
      </Field>

      <Field label="Пароль (от 8 символов)" error={errors.password?.message}>
        {(props) => <input {...props} type="password" autoComplete="new-password" {...register('password')} />}
      </Field>

      <Field label="Роль" error={errors.role?.message}>
        {(props) => (
          <select {...props} {...register('role')}>
            <option value="user">Пользователь (user)</option>
            <option value="admin">Администратор (admin)</option>
          </select>
        )}
      </Field>

      <label className={styles.checkboxRow}>
        <input type="checkbox" {...register('emailVerified')} />
        <span>Email подтверждён (разрешить вход сразу)</span>
      </label>

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <Submit saving={isSubmitting} savingLabel="Создание…">Создать профиль</Submit>
      </div>
    </form>
  );
}

function EditUserForm({
  user,
  currentAdminId,
  onClose,
  onSaved,
}: {
  user: AdminUserDto;
  currentAdminId: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const isSelf = user.id === currentAdminId;
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<AdminEditUserInput>({
    resolver: zodResolver(adminEditUserSchema, undefined, { raw: true }),
    defaultValues: {
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      newPassword: '',
    },
  });

  useEffect(() => {
    reset({
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      newPassword: '',
    });
  }, [user, reset]);

  async function onSubmit(values: AdminEditUserInput) {
    setServerError(null);
    try {
      await sendJson(`/api/admin/users/${encodeURIComponent(user.id)}`, 'PATCH', values);
      onSaved(`Профиль ${values.email.trim().toLowerCase()} обновлён.`);
      onClose();
    } catch (error) {
      setServerError(applyRequestError(error, editFields, setError));
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverError && <p className={styles.errorBox} role="alert">{serverError}</p>}

      <Field label="Имя" error={errors.name?.message}>
        {(props) => <input {...props} type="text" autoComplete="off" {...register('name')} />}
      </Field>

      <Field label="Email" error={errors.email?.message}>
        {(props) => <input {...props} type="email" autoComplete="off" {...register('email')} />}
      </Field>

      <Field label="Роль" error={errors.role?.message}>
        {(props) => (
          <select {...props} disabled={isSelf} {...register('role')}>
            <option value="user">Пользователь (user)</option>
            <option value="admin">Администратор (admin)</option>
          </select>
        )}
      </Field>
      {isSelf && <p className={styles.hint}>Нельзя снять роль администратора с собственного аккаунта.</p>}

      <label className={styles.checkboxRow}>
        <input type="checkbox" {...register('emailVerified')} />
        <span>Email подтверждён</span>
      </label>

      <Field label="Новый пароль (необязательно)" error={errors.newPassword?.message}>
        {(props) => (
          <input
            {...props}
            type="password"
            autoComplete="new-password"
            placeholder="Оставьте пустым, чтобы не менять"
            {...register('newPassword')}
          />
        )}
      </Field>
      {!isSelf && (
        <p className={styles.hint}>При смене пароля все активные сессии пользователя будут завершены.</p>
      )}

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <Submit saving={isSubmitting} savingLabel="Сохранение…">Сохранить</Submit>
      </div>
    </form>
  );
}

export function UserFormModal({ open, user, currentAdminId, onClose, onSaved }: UserFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={user ? 'Редактировать профиль' : 'Новый пользователь'}
      sheet
    >
      {open && (
        user
          ? <EditUserForm key={user.id} user={user} currentAdminId={currentAdminId} onClose={onClose} onSaved={onSaved} />
          : <CreateUserForm onClose={onClose} onSaved={onSaved} />
      )}
    </Modal>
  );
}
