'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, CircleCheck, LockKeyhole, Mail, UserRound, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import {
  authEmailSchema,
  changePasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from '@/entities/session';
import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';
import { localHref } from '@/shared/lib/local-href';
import { Field, Submit } from '@/shared/ui/form-field';

import styles from './auth-form.module.css';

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
    submit: 'Зарегистрироваться', success: 'Письмо для подтверждения почты отправлено. Перейдите по ссылке из письма — вы сразу попадёте в личный кабинет.',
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

function fieldError(name: FieldName) {
  if (name === 'email') return 'Укажите корректный адрес.';
  if (name === 'name') return 'Введите имя.';
  return 'Проверьте длину пароля.';
}

type AuthFormProps = {
  mode: FormMode;
  token?: string;
  nextHref?: string;
  onSuccess?: () => void;
};

export function AuthForm({ mode, token, nextHref, onSuccess }: AuthFormProps) {
  const config = forms[mode];
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const initialValues: FormValues = Object.fromEntries(config.fields.map((field) => [field, '']));
  if (token) initialValues.token = token;
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(config.schema),
    defaultValues: initialValues,
  });

  async function submit(data: FormValues) {
    setNotice('');
    setError('');
    try {
      await trackRequestLoading(async () => {
        const response = await fetch('/api/auth/' + config.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        if (!response.ok) {
          const payload: unknown = await response.json().catch(() => null);
          const message = payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
            ? payload.message
            : 'Не удалось выполнить запрос.';
          setError(message);
          return;
        }
        if (mode === 'login') {
          const payload: unknown = await response.json().catch(() => null);
          const serverTarget = payload && typeof payload === 'object' && 'redirectTo' in payload && typeof payload.redirectTo === 'string'
            ? localHref(payload.redirectTo)
            : undefined;
          const resolvedNext = localHref(nextHref) ?? serverTarget ?? '/garage';
          startNavigationLoading(resolvedNext, { fullReload: true });
          window.location.replace(resolvedNext);
          return;
        }
        reset();
        setNotice(config.success);
        onSuccess?.();
      });
    } catch {
      setError('Не удалось связаться с сервером. Попробуйте ещё раз.');
    }
  }

  return (
    <form className={styles.form} noValidate onSubmit={handleSubmit(submit)}>
      {token && <input type="hidden" {...register('token')} />}
      {config.fields.map((name) => {
        const field = fields[name];
        const Icon = field.icon;
        return (
          <Field key={name} label={field.label} error={errors[name] ? fieldError(name) : undefined} icon={<Icon size={18} />}>
            {(props) => (
              <input
                {...props}
                {...register(name)}
                type={field.type}
                autoComplete={mode === 'register' && name === 'password' ? 'new-password' : field.autoComplete}
                required
              />
            )}
          </Field>
        );
      })}
      <Submit saving={isSubmitting} savingLabel="Отправка…">{config.submit}</Submit>
      {notice && <p className={styles.notice} role="status"><CircleCheck size={18} aria-hidden="true" />{notice}</p>}
      {error && <p className={styles.error} role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>}
    </form>
  );
}
