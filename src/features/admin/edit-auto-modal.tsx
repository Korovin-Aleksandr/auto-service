'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import {
  adminEditAutoSchema, type AdminAutoDetailDto, type AdminEditAutoInput,
} from '@/entities/admin';
import type { CatalogItem, CatalogModel } from '@/entities/auto';
import { applyRequestError } from '@/shared/lib/form-errors';
import { sendJson } from '@/shared/lib/json-request';
import { Field, Submit } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';

type EditAutoModalProps = {
  auto: AdminAutoDetailDto | null;
  brands: CatalogItem[];
  models: CatalogModel[];
  onClose: () => void;
  onSaved: (updated: AdminAutoDetailDto, message: string) => void;
};

const fieldNames = [
  'vin', 'brandId', 'modelId', 'generation', 'productionYear', 'engineCode',
  'engineVolume', 'horsepower', 'fuelType', 'transmission', 'driveType', 'bodyType', 'color',
] as const;

function EditAutoForm({
  auto,
  brands,
  models,
  onClose,
  onSaved,
}: {
  auto: AdminAutoDetailDto;
  brands: CatalogItem[];
  models: CatalogModel[];
  onClose: () => void;
  onSaved: (updated: AdminAutoDetailDto, message: string) => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, control, setValue, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AdminEditAutoInput>({
    resolver: zodResolver(adminEditAutoSchema, undefined, { raw: true }),
    defaultValues: {
      vin: auto.vin,
      brandId: auto.brandId,
      modelId: auto.modelId,
      generation: auto.generation ?? '',
      productionYear: auto.productionYear?.toString() ?? '',
      engineCode: auto.engineCode ?? '',
      engineVolume: auto.engineVolume ?? '',
      horsepower: auto.horsepower?.toString() ?? '',
      fuelType: auto.fuelType,
      transmission: auto.transmission ?? '',
      driveType: auto.driveType ?? '',
      bodyType: auto.bodyType ?? '',
      color: auto.color ?? '',
    },
  });

  const selectedBrandId = useWatch({ control, name: 'brandId' });
  const visibleModels = models.filter((item) => item.brandId === selectedBrandId);

  async function onSubmit(values: AdminEditAutoInput) {
    setServerError(null);
    try {
      const result = await sendJson(`/api/admin/autos/${encodeURIComponent(auto.id)}`, 'PATCH', values) as {
        auto: AdminAutoDetailDto;
      };
      onSaved(result.auto, `Характеристики автомобиля ${result.auto.vin} сохранены.`);
      onClose();
    } catch (error) {
      setServerError(applyRequestError(error, fieldNames, setError));
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {serverError && <p className={styles.errorBox} role="alert">{serverError}</p>}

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
              <option value="">Выберите модель</option>
              {visibleModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          )}
        </Field>
      </div>

      <div className={styles.gridTwo}>
        <Field label="Год выпуска" error={errors.productionYear?.message}>
          {(props) => <input {...props} type="text" inputMode="numeric" {...register('productionYear')} />}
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
          {(props) => <input {...props} type="text" inputMode="decimal" {...register('engineVolume')} />}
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

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={isSubmitting}>
          Отмена
        </button>
        <Submit saving={isSubmitting} savingLabel="Сохранение…">Сохранить изменения</Submit>
      </div>
    </form>
  );
}

export function EditAutoModal({ auto, brands, models, onClose, onSaved }: EditAutoModalProps) {
  return (
    <Modal open={Boolean(auto)} onClose={onClose} title="Редактировать автомобиль" sheet wide>
      {auto && <EditAutoForm key={auto.id} auto={auto} brands={brands} models={models} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}
