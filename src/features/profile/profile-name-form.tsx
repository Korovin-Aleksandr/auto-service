'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { editProfileSchema } from '@/entities/profile';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { Field, Submit } from '@/shared/ui/form-field';

import styles from './profile.module.css';

type ProfileNameFormProps = {
  name: string;
};

type ProfileNameValues = {
  name: string;
};

export function ProfileNameForm({ name }: ProfileNameFormProps) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const { register, reset, handleSubmit, setError, formState: { errors, isDirty, isSubmitting } } = useForm<ProfileNameValues>({
    defaultValues: { name }, resolver: zodResolver(editProfileSchema),
  });

  async function submitName(data: ProfileNameValues) {
    if (!isDirty) return;
    setSaved(false);
    try {
      await sendJson('/api/profile', 'PATCH', data);
      reset(data);
      setSaved(true);
      router.refresh();
    } catch (error) {
      setError('root', { message: applyRequestError<ProfileNameValues>(error, ['name'], setError) });
    }
  }

  return (
    <form className={styles.form} noValidate onChange={() => setSaved(false)} onSubmit={handleSubmit(submitName)}>
      <Field label="Имя" error={errors.name?.message}>
        {(props) => <input {...props} {...register('name')} autoComplete="name" maxLength={128} required />}
      </Field>
      {errors.root?.message && <p className={styles.notice} role="alert">{errors.root.message}</p>}
      <Submit saving={isSubmitting} disabled={!isDirty} className={styles.submit}>Сохранить имя</Submit>
      {saved && <p className={styles.success} role="status">Имя сохранено.</p>}
    </form>
  );
}
