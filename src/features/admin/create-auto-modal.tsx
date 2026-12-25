'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { adminCreateAutoSchema, type AdminCreateAutoInput } from '@/entities/admin';
import type { CatalogItem, CatalogModel } from '@/entities/auto';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { Field, Submit } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';

export type AdminUserOption = {
  id: string;
  name: string;
  email: string;
  frozenAt: string | null;
};

type CreateAutoModalProps = {
  open: boolean;
  users: AdminUserOption[];
  brands: CatalogItem[];
  models: CatalogModel[];
  today: string;
  onClose: () => void;
  onCreated: (message: string) => void;
};

const fieldNames = [
  'userId', 'licensePlate', 'startedAt', 'purchaseMileage', 'purchasePrice', 'nickname', 'description',
  'ratingEnabled', 'vin', 'brandId', 'modelId', 'generation', 'productionYear', 'engineCode',
  'engineVolume', 'horsepower', 'fuelType', 'transmission', 'driveType', 'bodyType', 'color',
] as const;

function CreateAutoForm({
  users,
  brands,
  models,
  today,
  onClose,
  onCreated,
}: Omit<CreateAutoModalProps, 'open'>) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, control, setValue, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AdminCreateAutoInput>({
    resolver: zodResolver(adminCreateAutoSchema, undefined, { raw: true }),
    defaultValues: {
      userId: users[0]?.id ?? '',
      licensePlate: '',
      startedAt: today,
      purchaseMileage: '',
      purchasePrice: '',
      nickname: '',
      description: '',
      ratingEnabled: false,
      vin: '',
      brandId: '',
      modelId: '',
      generation: '',
      productionYear: '',
      engineCode: '',
      engineVolume: '',
      horsepower: '',
      fuelType: 'gasoline',
      transmission: '',
      driveType: '',
      bodyType: '',
      color: '',
    },
  });

  const selectedBrandId = useWatch({ control, name: 'brandId' });
  const visibleModels = models.filter((item) => item.brandId === selectedBrandId);

  async function onSubmit(values: AdminCreateAutoInput) {
    setServerError(null);
    try {
      await sendJson('/api/admin/autos', 'POST', values);
      onCreated(`Автомобиль ${values.vin.trim().toUpperCase()} добавлен.`);
      onClose();
    } catch (error) {
      setServerError(applyRequestError(error, fieldNames, setError));
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverError && <p className={styles.errorBox} role="alert">{serverError}</p>}

      <p className={styles.sectionTitle}>Владелец и учёт</p>

      <Field label="Владелец" error={errors.userId?.message}>
        {(props) => (
          <select {...props} {...register('userId')}>
            <option value="">Выберите пользователя</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email}){u.frozenAt ? ' [заморожен]' : ''}
              </option>
            ))}
          </select>
        )}
      </Field>

      <div className={styles.gridTwo}>
        <Field label="Гос. номер" error={errors.licensePlate?.message}>
          {(props) => <input {...props} type="text" placeholder="А123ВС77" {...register('licensePlate')} />}
        </Field>
        <Field label="Дата начала владения" error={errors.startedAt?.message}>
          {(props) => <input {...props} type="date" max={today} {...register('startedAt')} />}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Пробег при покупке, км" error={errors.purchaseMileage?.message}>
          {(props) => <input {...props} type="text" inputMode="numeric" {...register('purchaseMileage')} />}
        </Field>
        <Field label="Цена покупки, ₽" error={errors.purchasePrice?.message}>
          {(props) => <input {...props} type="text" inputMode="decimal" {...register('purchasePrice')} />}
        </Field>
      </div>

      <Field label="Название в гараже (необязательно)" error={errors.nickname?.message}>
        {(props) => <input {...props} type="text" {...register('nickname')} />}
      </Field>

      <label className={styles.checkboxRow}>
        <input type="checkbox" {...register('ratingEnabled')} />
        <span>Участвует в квартальном рейтинге</span>
      </label>

      <p className={styles.sectionTitle}>Характеристики автомобиля</p>

      <Field label="VIN (17 символов)" error={errors.vin?.message}>
        {(props) => <input {...props} type="text" maxLength={17} {...register('vin')} />}
      </Field>

      <div className={styles.gridTwo}>
        <Field label="Марка" error={errors.brandId?.message}>
          {(props) => {
            const field = register('brandId');
            return (
              <select
                {...props}
                {...field}
                onChange={(event) => {
                  field.onChange(event);
                  setValue('modelId', '');
                }}
              >
                <option value="">Выберите марку</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            );
          }}
        </Field>

        <Field label="Модель" error={errors.modelId?.message}>
          {(props) => (
            <select {...props} disabled={!selectedBrandId} {...register('modelId')}>
              <option value="">{selectedBrandId ? 'Выберите модель' : 'Сначала выберите марку'}</option>
              {visibleModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          )}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Год выпуска" error={errors.productionYear?.message}>
          {(props) => <input {...props} type="text" inputMode="numeric" placeholder="2020" {...register('productionYear')} />}
        </Field>
        <Field label="Поколение" error={errors.generation?.message}>
          {(props) => <input {...props} type="text" {...register('generation')} />}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Тип топлива" error={errors.fuelType?.message}>
          {(props) => (
            <select {...props} {...register('fuelType')}>
              <option value="gasoline">Бензин</option>
              <option value="diesel">Дизель</option>
            </select>
          )}
        </Field>
        <Field label="Мощность, л.с." error={errors.horsepower?.message}>
          {(props) => <input {...props} type="text" inputMode="numeric" {...register('horsepower')} />}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Объём двигателя, л" error={errors.engineVolume?.message}>
          {(props) => <input {...props} type="text" inputMode="decimal" placeholder="2.0" {...register('engineVolume')} />}
        </Field>
        <Field label="Код двигателя" error={errors.engineCode?.message}>
          {(props) => <input {...props} type="text" {...register('engineCode')} />}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="КПП" error={errors.transmission?.message}>
          {(props) => <input {...props} type="text" {...register('transmission')} />}
        </Field>
        <Field label="Привод" error={errors.driveType?.message}>
          {(props) => <input {...props} type="text" {...register('driveType')} />}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Кузов" error={errors.bodyType?.message}>
          {(props) => <input {...props} type="text" {...register('bodyType')} />}
        </Field>
        <Field label="Цвет" error={errors.color?.message}>
          {(props) => <input {...props} type="text" {...register('color')} />}
        </Field>
      </div>

      <Field label="Комментарий владельца" error={errors.description?.message}>
        {(props) => <textarea {...props} rows={2} {...register('description')} />}
      </Field>

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <Submit saving={isSubmitting} savingLabel="Добавление…">Добавить автомобиль</Submit>
      </div>
    </form>
  );
}

export function CreateAutoModal({ open, ...rest }: CreateAutoModalProps) {
  return (
    <Modal open={open} onClose={rest.onClose} title="Добавить автомобиль" sheet wide>
      {open && <CreateAutoForm {...rest} />}
    </Modal>
  );
}
