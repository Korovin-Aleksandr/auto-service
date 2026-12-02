'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, CircleCheck, LockKeyhole, Mail, UserRound, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import {
  authEmailSchema,
  changePasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type AuthErrorDto,
} from '@/features/auth';

import styles from './auth.module.css';

type FieldName = 'name' | 'email' | 'password' | 'currentPassword' | 'newPassword';
type FormMode = 'register' | 'login' | 'forgot' | 'resend' | 'reset' | 'change';
type FormValues = Record<string, string>;

const fields = {
  name: { label: 'Имя', type: 'text', autoComplete: 'name', icon: UserRound },
  email: { label: 'Электронная почта', type: 'email', autoComplete: 'email', icon: Mail },
  password: { label: 'Пароль', type: 'password', autoComplete: 'current-password', icon: LockKeyhole },
  currentPassword: { label: 'Текущий пароль', type: 'password', autoComplete: 'current-password', icon: LockKeyhole },
  newPassword: { label: 'Новый пароль', type: 'password', autoComplete: 'new-password', icon: LockKeyhole },
} satisfies Record<FieldName, { label: string; type: string; autoComplete: string; icon: LucideIcon }>;

const forms: Record<FormMode, {
  schema: z.ZodType<FormValues, FormValues>;
  endpoint: string;
  fields: FieldName[];
  submit: string;
  success: string;
}> = {
  register: {
    schema: signUpSchema, endpoint: 'sign-up/email', fields: ['name', 'email', 'password'],
    submit: 'Зарегистрироваться', success: 'Если для адреса требуется подтверждение, письмо придёт на почту.',
  },
  login: {
    schema: signInSchema, endpoint: 'sign-in/email', fields: ['email', 'password'],
    submit: 'Войти', success: '',
  },
  forgot: {
    schema: authEmailSchema, endpoint: 'request-password-reset', fields: ['email'],
    submit: 'Отправить ссылку', success: 'Если аккаунт существует, письмо со ссылкой придёт на почту.',
  },
  resend: {
    schema: authEmailSchema, endpoint: 'send-verification-email', fields: ['email'],
    submit: 'Отправить письмо', success: 'Если для адреса требуется подтверждение, письмо придёт на почту.',
  },
  reset: {
    schema: resetPasswordSchema, endpoint: 'reset-password', fields: ['newPassword'],
    submit: 'Сохранить пароль', success: 'Пароль обновлён. Теперь можно войти.',
  },
  change: {
    schema: changePasswordSchema, endpoint: 'change-password', fields: ['currentPassword', 'newPassword'],
    submit: 'Изменить пароль', success: 'Пароль обновлён. Другие сеансы завершены.',
  },
};

export function AuthForm({ mode, token, onSuccess }: {
  mode: FormMode;
  token?: string;
  onSuccess?: () => void;
}) {
  const config = forms[mode];
  const router = useRouter();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(config.schema),
    defaultValues: token ? { token } : {},
  });

  async function submit(data: FormValues) {
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/auth/' + config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const payload: Partial<AuthErrorDto> = await response.json();
        setError(payload.message ?? 'Не удалось выполнить запрос.');
        return;
      }
      if (mode === 'login') {
        router.replace('/dashboard');
        return;
      }
      reset();
      setNotice(config.success);
      onSuccess?.();
    } catch {
      setError('Не удалось связаться с сервером. Попробуйте ещё раз.');
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(submit)}>
      {token && <input type="hidden" {...register('token')} />}
      {config.fields.map((name) => {
        const field = fields[name];
        const Icon = field.icon;
        const id = mode + '-' + name;
        const invalid = Boolean(errors[name]);
        return (
          <div key={name} className={styles.field}>
            <label htmlFor={id}>{field.label}</label>
            <span className={styles.fieldBox}>
              <Icon size={18} aria-hidden="true" />
              <input
                id={id}
                type={field.type}
                autoComplete={mode === 'register' && name === 'password' ? 'new-password' : field.autoComplete}
                required
                aria-invalid={invalid}
                aria-describedby={invalid ? id + '-error' : undefined}
                {...register(name)}
              />
            </span>
            {invalid && (
              <span className={styles.fieldError} id={id + '-error'}>
                {name === 'email' ? 'Укажите корректный адрес.' :
                  name === 'name' ? 'Введите имя.' : 'Проверьте длину пароля.'}
              </span>
            )}
          </div>
        );
      })}
      <button className={styles.action} disabled={isSubmitting} type="submit">{config.submit}</button>
      {notice && <p className={styles.notice} role="status"><CircleCheck size={18} aria-hidden="true" />{notice}</p>}
      {error && <p className={styles.error} role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
    </form>
  );
}
