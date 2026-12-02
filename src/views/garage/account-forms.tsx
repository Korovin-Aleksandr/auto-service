'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { catalogNameSchema, type CatalogItem, type CatalogModel } from '@/entities/auto';
import { editProfileSchema } from '@/features/profile';
import { sendJson } from '@/shared/lib/json-request';

import { applyRequestError, Field, Submit } from './forms';
import styles from './garage.module.css';

export function ProfileNameForm({ name }: { name: string }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const { register, reset, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { name }, resolver: zodResolver(editProfileSchema),
  });
  return (
    <form className={styles.form} noValidate onChange={() => setSaved(false)} onSubmit={handleSubmit(async (data) => {
      setSaved(false);
      try {
        await sendJson('/api/profile', 'PATCH', data);
        reset(data);
        setSaved(true);
        router.refresh();
      } catch (error) {
        setError('root', { message: applyRequestError(error, ['name'], setError) });
      }
    })}>
      <Field label="Имя" error={errors.name?.message}>
        {(props) => <input {...props} {...register('name')} autoComplete="name" maxLength={128} required />}
      </Field>
      {errors.root?.message && <p className={styles.notice} role="alert">{errors.root.message}</p>}
      <Submit saving={isSubmitting}>Сохранить имя</Submit>
      {saved && <p className={styles.success} role="status">Имя сохранено.</p>}
    </form>
  );
}

const nameSchema = z.object({ name: catalogNameSchema });

function CatalogForm({ kind, item, brandId }: {
  kind: 'brand' | 'model';
  brandId?: string;
  item?: CatalogItem;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const { register, reset, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { name: item?.name ?? '' }, resolver: zodResolver(nameSchema),
  });
  const singular = kind === 'brand' ? 'марку' : 'модель';
  return (
    <form className={styles.catalogForm} noValidate onChange={() => setSaved(false)} onSubmit={handleSubmit(async ({ name }) => {
      setSaved(false);
      try {
        const payload = item ? { kind, id: item.id, name } : { kind, name, ...(brandId ? { brandId } : {}) };
        await sendJson('/api/admin/catalog', item ? 'PATCH' : 'POST', payload);
        reset({ name: item ? name : '' });
        setSaved(true);
        router.refresh();
      } catch (error) {
        setError('root', { message: applyRequestError(error, ['name'], setError) });
      }
    })}>
      <Field label={kind === 'brand' ? 'Название марки' : 'Название модели'} error={errors.name?.message}>
        {(props) => <input {...props} {...register('name')} maxLength={80} required />}
      </Field>
      <Submit saving={isSubmitting}>{item ? 'Сохранить' : 'Добавить ' + singular}</Submit>
      {errors.root?.message && <p className={styles.notice} role="alert">{errors.root.message}</p>}
      {saved && <p className={styles.success} role="status">{item ? 'Название сохранено.' : 'Запись добавлена.'}</p>}
    </form>
  );
}

export function CatalogManager({ brands, models }: { brands: CatalogItem[]; models: CatalogModel[] }) {
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [selectedModelId, setSelectedModelId] = useState('');
  const brand = brands.find((item) => item.id === selectedBrandId);
  const visibleModels = models.filter((item) => item.brandId === selectedBrandId);
  const model = visibleModels.find((item) => item.id === selectedModelId);

  return <div className={styles.page}>
    <h1>Справочник автомобилей</h1>
    <section className={styles.panel}>
      <h2>Добавить марку</h2>
      <CatalogForm kind="brand" />
    </section>
    <section className={styles.panel}>
      <h2>Марки и модели</h2>
      <Field label="Марка">
        {(props) => <select {...props} value={selectedBrandId} onChange={(event) => {
          setSelectedBrandId(event.target.value);
          setSelectedModelId('');
        }}>
          <option value="">Выберите марку</option>
          {brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>}
      </Field>
      {brand && <>
        <CatalogForm key={brand.id} kind="brand" item={brand} />
        <h3>Добавить модель</h3>
        <CatalogForm key={brand.id + '-model'} kind="model" brandId={brand.id} />
        <Field label="Модель для редактирования">
          {(props) => <select {...props} value={selectedModelId} onChange={(event) => setSelectedModelId(event.target.value)}>
            <option value="">{visibleModels.length ? 'Выберите модель' : 'Модели пока не добавлены'}</option>
            {visibleModels.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>}
        </Field>
        {model && <CatalogForm key={model.id} kind="model" item={model} />}
      </>}
    </section>
  </div>;
}
