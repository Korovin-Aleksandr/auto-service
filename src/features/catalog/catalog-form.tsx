'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { catalogNameSchema, type CatalogItem } from '@/entities/auto';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { Field, Submit } from '@/shared/ui/form-field';

import styles from './catalog-form.module.css';

const nameSchema = z.object({ name: catalogNameSchema });

type CatalogValues = z.output<typeof nameSchema>;

type CatalogFormProps = {
  kind: 'brand' | 'model';
  brandId?: string;
  item?: CatalogItem;
};

export function CatalogForm({ kind, item, brandId }: CatalogFormProps) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const { register, reset, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<CatalogValues>({
    defaultValues: { name: item?.name ?? '' }, resolver: zodResolver(nameSchema),
  });
  const singular = kind === 'brand' ? 'марку' : 'модель';

  async function submitCatalog({ name }: CatalogValues) {
    setSaved(false);
    try {
      const payload = item ? { kind, id: item.id, name } : { kind, name, ...(brandId ? { brandId } : {}) };
      await sendJson('/api/admin/catalog', item ? 'PATCH' : 'POST', payload);
      reset({ name: item ? name : '' });
      setSaved(true);
      router.refresh();
    } catch (error) {
      setError('root', { message: applyRequestError<CatalogValues>(error, ['name'], setError) });
    }
  }

  return (
    <form className={styles.catalogForm} noValidate onChange={() => setSaved(false)} onSubmit={handleSubmit(submitCatalog)}>
      <Field label={kind === 'brand' ? 'Название марки' : 'Название модели'} error={errors.name?.message}>
        {(props) => <input {...props} {...register('name')} maxLength={80} required />}
      </Field>
      <Submit saving={isSubmitting}>{item ? 'Сохранить' : 'Добавить ' + singular}</Submit>
      {errors.root?.message && <p className={styles.notice} role="alert">{errors.root.message}</p>}
      {saved && <p className={styles.success} role="status">{item ? 'Название сохранено.' : 'Запись добавлена.'}</p>}
    </form>
  );
}
