'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CarFront, Gauge, Hash, Plus, Wallet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Controller, useForm, useWatch, type FieldValues, type Path, type UseFormSetError } from 'react-hook-form';
import type { z } from 'zod';

import {
  autoIdSchema, createAutoSchema, finishOwnershipSchema, formatPriceInput,
  type AutoInput, type CatalogItem, type CatalogModel,
} from '@/entities/auto';
import type { OwnedAuto } from '@/server/garage/autos';
import { RequestError, sendJson } from '@/shared/lib/json-request';
import { DatePicker } from '@/shared/ui/date-picker';

import styles from './garage.module.css';

export function Field({ label, error, icon, children }: {
  label: string;
  error?: string;
  icon?: ReactNode;
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.control}>
        {icon && <span className={styles.controlIcon} aria-hidden="true">{icon}</span>}
        {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? id + '-error' : undefined })}
      </div>
      {error && <span id={id + '-error'} className={styles.error}>{error}</span>}
    </div>
  );
}

export function Submit({ saving, disabled, children }: { saving: boolean; disabled?: boolean; children: ReactNode }) {
  return (
    <button className={styles.primary} type="submit" disabled={saving || disabled} aria-busy={saving || undefined}>
      {saving ? 'Сохранение…' : children}
    </button>
  );
}

export function applyRequestError<T extends FieldValues>(
  error: unknown, fields: readonly Path<T>[], setError: UseFormSetError<T>,
) {
  if (error instanceof RequestError) {
    let first = true;
    for (const field of fields) {
      const message = error.fieldErrors?.[field]?.[0];
      if (!message) continue;
      setError(field, { type: error.code ?? 'server', message }, { shouldFocus: first });
      first = false;
    }
  }
  return error instanceof RequestError ? error.message : 'Не удалось сохранить данные. Попробуйте ещё раз.';
}

const blank: AutoInput = {
  vin: '', brandId: '', modelId: '', generation: '', productionYear: '', engineCode: '', engineVolume: '',
  horsepower: '', fuelType: '', transmission: '', driveType: '', bodyType: '', color: '', nickname: '',
  description: '', startedAt: '', purchaseMileage: '', purchasePrice: '',
};
const autoFields = Object.keys(blank).filter((key): key is keyof AutoInput => Object.hasOwn(blank, key));

const detailFields = [
  ['generation', 'Поколение'], ['productionYear', 'Год выпуска', 'numeric'], ['engineCode', 'Код двигателя'],
  ['engineVolume', 'Объём двигателя, л', 'decimal'], ['horsepower', 'Мощность, л. с.', 'numeric'],
  ['fuelType', 'Топливо'], ['transmission', 'Коробка передач'], ['driveType', 'Привод'],
  ['bodyType', 'Кузов'], ['color', 'Цвет'],
] as const;

export function AutoForms({ item, brands, models, today, supportEmail }: {
  item?: OwnedAuto;
  brands: CatalogItem[];
  models: CatalogModel[];
  today: string;
  supportEmail?: string;
}) {
  const router = useRouter();
  const [unavailable, setUnavailable] = useState(false);
  const [showCharacteristics, setShowCharacteristics] = useState(Boolean(item));
  const [finishing, setFinishing] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const defaultValues: AutoInput = item ? {
    ...blank,
    vin: item.vin,
    brandId: item.brandId,
    modelId: item.modelId,
    nickname: item.nickname ?? '',
    description: item.description ?? '',
    startedAt: item.startedAt,
    purchaseMileage: item.purchaseMileage?.toString() ?? '',
    purchasePrice: formatPriceInput(item.purchasePrice),
  } : { ...blank, startedAt: today };
  if (item) {
    for (const [key] of detailFields) defaultValues[key] = item[key]?.toString() ?? '';
  }
  const {
    register, control, setValue, handleSubmit, reset, setError,
    formState: { defaultValues: savedValues, isDirty, errors, isSubmitting },
  } = useForm({ defaultValues, resolver: zodResolver(createAutoSchema, undefined, { raw: true }) });
  const brandId = useWatch({ control, name: 'brandId' });
  const visibleModels = models.filter((model) => model.brandId === brandId);
  const brandProps = register('brandId');

  function field(key: keyof AutoInput, label: string, options?: ComponentProps<'input'>, icon?: ReactNode) {
    return (
      <Field key={key} label={label} error={errors[key]?.message} icon={icon}>
        {(accessibility) => <input {...options} {...register(key)} {...accessibility} />}
      </Field>
    );
  }

  const submitAuto = (stay: boolean) => handleSubmit(async (values) => {
    if (finishing) return;
    const payload = item
      ? Object.fromEntries(autoFields
        .filter((key) => key !== 'vin' && values[key] !== savedValues?.[key])
        .map((key) => [key, values[key]]))
      : values;
    if (item && Object.keys(payload).length === 0) return;
    setUnavailable(false);
    setSaveNotice('');
    try {
      const response = await sendJson(item ? '/api/autos/' + item.id : '/api/autos', item ? 'PATCH' : 'POST', payload);
      if (stay) {
        reset(values);
        setSaveNotice('Изменения сохранены.');
        return;
      }
      if (item) {
        window.location.replace('/garage/' + item.id);
        return;
      }
      const id = autoIdSchema.parse(response && typeof response === 'object' && 'id' in response ? response.id : null);
      router.replace('/garage/' + id);
      router.refresh();
    } catch (error) {
      setUnavailable(error instanceof RequestError && error.code === 'VIN_UNAVAILABLE');
      setError('root', { message: applyRequestError<AutoInput>(error, autoFields, setError) });
    }
  }, (invalid) => {
    if (detailFields.some(([key]) => invalid[key])) setShowCharacteristics(true);
  });

  return <>
    <form noValidate onSubmit={submitAuto(false)}>
      <fieldset className={styles.formFields} disabled={finishing || isSubmitting}>
        <div className={styles.form}>
          <section className={styles.panel}>
            <h2>Автомобиль</h2>
            {item ? <p className={styles.muted}>VIN {item.vin}</p> : field('vin', 'VIN', {
              maxLength: 17, autoCapitalize: 'characters', spellCheck: false, required: true,
            }, <Hash size={18} />)}
            {item && <input type="hidden" {...register('vin')} />}
            <div className={styles.grid}>
              <Field label="Марка" error={errors.brandId?.message} icon={<CarFront size={18} />}>
                {(props) => <select {...props} {...brandProps} required onChange={(event) => {
                  void brandProps.onChange(event);
                  setValue('modelId', '', { shouldDirty: true });
                }}>
                  <option value="">Выберите марку</option>
                  {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
                </select>}
              </Field>
              <Field label="Модель" error={errors.modelId?.message}>
                {(props) => <Controller name="modelId" control={control} render={({ field }) => <select {...props} {...field} required>
                  <option value="">{brandId && !visibleModels.length ? 'Модели пока не добавлены' : 'Выберите модель'}</option>
                  {visibleModels.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
                </select>} />}
              </Field>
            </div>
            <details
              open={showCharacteristics}
              onToggle={(event) => setShowCharacteristics(event.currentTarget.open)}
              className={styles.details}
            >
              <summary>Характеристики</summary>
              <div className={styles.grid}>
                {detailFields.map(([name, label, inputMode]) => field(name, label, { inputMode }))}
              </div>
            </details>
          </section>
          <section className={styles.panel}>
            <h2>Владение</h2>
            <div className={styles.grid}>
              <Field label="Дата приобретения" error={errors.startedAt?.message}>
                {(props) => <Controller name="startedAt" control={control} render={({ field }) =>
                  <DatePicker {...props} {...field} label="Дата приобретения" max={today} required />
                } />}
              </Field>
              {field('purchaseMileage', 'Пробег при покупке, км', { inputMode: 'numeric' }, <Gauge size={18} />)}
              {field('purchasePrice', 'Цена покупки, ₽', { inputMode: 'decimal' }, <Wallet size={18} />)}
              {field('nickname', 'Личное название')}
            </div>
            <Field label="Описание" error={errors.description?.message}>
              {(props) => <textarea {...props} {...register('description')} maxLength={1000} rows={3} />}
            </Field>
          </section>
          {errors.root?.message && <p className={styles.notice} role="alert">
            {errors.root.message}
            {unavailable && supportEmail && <> <a href={'mailto:' + supportEmail}>Написать в поддержку</a></>}
          </p>}
          <Submit saving={isSubmitting} disabled={Boolean(item) && !isDirty}>
            {item ? 'Сохранить изменения' : <><Plus size={19} /> Добавить автомобиль</>}
          </Submit>
        </div>
      </fieldset>
    </form>
    {item && <FinishForm
      item={item}
      today={today}
      startedAt={savedValues?.startedAt ?? item.startedAt}
      finishing={finishing}
      savingAuto={isSubmitting}
      autoChanges={isDirty}
      saveNotice={saveNotice}
      onSaveAuto={() => void submitAuto(true)()}
      onDiscardAuto={() => {
        reset();
        setSaveNotice('Изменения отброшены.');
      }}
      onFinishingChange={setFinishing}
    />}
  </>;
}

type FinishInput = z.input<typeof finishOwnershipSchema>;

function FinishForm({
  item, today, startedAt, finishing, savingAuto, autoChanges, saveNotice, onSaveAuto, onDiscardAuto, onFinishingChange,
}: {
  item: OwnedAuto;
  today: string;
  startedAt: string;
  finishing: boolean;
  savingAuto: boolean;
  autoChanges: boolean;
  saveNotice: string;
  onSaveAuto: () => void;
  onDiscardAuto: () => void;
  onFinishingChange: (value: boolean) => void;
}) {
  const router = useRouter();
  const { register, control, getValues, setValue, clearErrors, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { endedAt: today, saleMileage: '', salePrice: '', confirmedSaleMileage: null },
    resolver: zodResolver(finishOwnershipSchema, undefined, { raw: true }),
  });
  const mileage = register('saleMileage');
  const needsConfirmation = errors.saleMileage?.type === 'LOWER_MILEAGE_CONFIRMATION_REQUIRED';
  return (
    <form noValidate onSubmit={handleSubmit(async (values) => {
      if (autoChanges || savingAuto || finishing) return;
      onFinishingChange(true);
      try {
        await sendJson('/api/autos/' + item.id + '/ownerships/' + item.ownershipId + '/finish', 'POST', values);
        router.replace('/garage/' + item.id + '?ownershipId=' + item.ownershipId);
        router.refresh();
      } catch (error) {
        setError('root', { message: applyRequestError<FinishInput>(error, ['endedAt', 'saleMileage', 'salePrice'], setError) });
        onFinishingChange(false);
      }
    })}>
      <fieldset className={styles.formFields} disabled={savingAuto || finishing || isSubmitting}>
        <div className={styles.panel}>
          <h2>Завершить владение</h2>
          <p className={styles.muted}>Автомобиль переместится в архив. Данные этого периода останутся доступны.</p>
          <div className={styles.grid}>
            <Field label="Дата завершения" error={errors.endedAt?.message}>
              {(props) => <Controller name="endedAt" control={control} render={({ field }) =>
                <DatePicker {...props} {...field} label="Дата завершения" min={startedAt} max={today} required />
              } />}
            </Field>
            <Field label="Пробег на дату завершения, км" error={errors.saleMileage?.message} icon={<Gauge size={18} />}>
              {(props) => <input {...props} {...mileage} inputMode="numeric" onChange={(event) => {
                setValue('confirmedSaleMileage', null);
                if (needsConfirmation) {
                  clearErrors('saleMileage');
                  clearErrors('root');
                }
                void mileage.onChange(event);
              }} />}
            </Field>
            <Field label="Цена продажи, ₽" error={errors.salePrice?.message} icon={<Wallet size={18} />}>
              {(props) => <input {...props} {...register('salePrice')} inputMode="decimal" />}
            </Field>
          </div>
          {needsConfirmation && <Controller name="confirmedSaleMileage" control={control} render={({ field }) =>
            <label className={styles.check}>
              <input type="checkbox" ref={field.ref} checked={field.value != null} onChange={(event) => {
                field.onChange(event.currentTarget.checked ? Number(getValues('saleMileage')) : null);
              }} /> Подтверждаю меньшее показание одометра
            </label>
          } />}
          {errors.root?.message && <p className={styles.notice} role="alert">{errors.root.message}</p>}
          {autoChanges ? <>
            <p className={styles.notice}>Перед завершением владения сохраните или отбросьте изменения автомобиля.</p>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={onSaveAuto}>Сохранить правки</button>
              <button type="button" className={styles.secondary} onClick={onDiscardAuto}>Отбросить правки</button>
            </div>
          </> : <>
            {saveNotice && <p className={styles.success} role="status">{saveNotice}</p>}
            <Submit saving={finishing || isSubmitting}>Подтвердить завершение</Submit>
          </>}
        </div>
      </fieldset>
    </form>
  );
}

export function PrimaryButton({ id }: { id: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  return <>
    <button className={styles.secondary} disabled={saving} onClick={async () => {
      setSaving(true);
      setError('');
      try {
        await sendJson('/api/autos/' + id + '/primary', 'PUT');
        router.refresh();
      } catch (error) {
        setError(error instanceof RequestError ? error.message : 'Не удалось выбрать основной автомобиль.');
      } finally {
        setSaving(false);
      }
    }}>{saving ? 'Сохранение…' : 'Сделать основным'}</button>
    {error && <p className={styles.notice} role="alert">{error}</p>}
  </>;
}
