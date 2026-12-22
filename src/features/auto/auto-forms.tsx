'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CarFront, Fuel, Gauge, Hash, Plus, RectangleHorizontal, Wallet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type ChangeEvent, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form';
import type { z } from 'zod';

import {
  autoIdSchema, createAutoSchema, finishOwnershipSchema,
  type AutoInput, type CatalogItem, type CatalogModel, type OwnedAuto,
} from '@/entities/auto';
import { autoFuelTypeIds, autoFuelTypeNames, profileFuelType } from '@/entities/fuel';
import { formatCalendarDate } from '@/shared/lib/calendar-date';
import { applyRequestError } from '@/shared/lib/form-errors';
import { RequestError, sendJson } from '@/shared/lib/json-request';
import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';
import { formatPriceInput } from '@/shared/lib/ruble-amount';
import { DatePicker } from '@/shared/ui/date-picker';
import { Field, Submit } from '@/shared/ui/form-field';

import styles from './auto-forms.module.css';

const blank: AutoInput = {
  vin: '', licensePlate: '', brandId: '', modelId: '', generation: '', productionYear: '', engineCode: '', engineVolume: '',
  horsepower: '', fuelType: '', transmission: '', driveType: '', bodyType: '', color: '', nickname: '',
  description: '', startedAt: '', purchaseMileage: '', purchasePrice: '',
};
const autoFields = Object.keys(blank).filter((key): key is keyof AutoInput => Object.hasOwn(blank, key));

const detailFields = [
  ['generation', 'Поколение'], ['productionYear', 'Год выпуска', 'numeric'], ['engineCode', 'Код двигателя'],
  ['engineVolume', 'Объём двигателя, л', 'decimal'], ['horsepower', 'Мощность, л. с.', 'numeric'],
  ['transmission', 'Коробка передач'], ['driveType', 'Привод'],
  ['bodyType', 'Кузов'], ['color', 'Цвет'],
] as const;

type AutoFormsProps = {
  item?: OwnedAuto;
  brands: CatalogItem[];
  models: CatalogModel[];
  today: string;
  supportEmail?: string;
  extraSection?: ReactNode;
  hasExtraChanges?: boolean;
  onSaveExtra?: () => Promise<void>;
  onDiscardExtra?: () => void;
};

export function AutoForms({
  item, brands, models, today, supportEmail, extraSection, hasExtraChanges = false, onSaveExtra, onDiscardExtra,
}: AutoFormsProps) {
  const router = useRouter();
  const submitting = useRef(false);
  const [leaving, startTransition] = useTransition();
  const [unavailable, setUnavailable] = useState(false);
  const [showCharacteristics, setShowCharacteristics] = useState(Boolean(item));
  const [finishing, setFinishing] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [confirmPurchase, setConfirmPurchase] = useState(false);
  const defaultValues: AutoInput = item ? {
    ...blank,
    vin: item.vin,
    licensePlate: item.licensePlate,
    brandId: item.brandId,
    modelId: item.modelId,
    nickname: item.nickname ?? '',
    fuelType: profileFuelType(item.fuelType) ?? '',
    description: item.description ?? '',
    startedAt: item.startedAt,
    purchaseMileage: item.purchaseMileage?.toString() ?? '',
    purchasePrice: formatPriceInput(item.purchasePrice),
  } : { ...blank, startedAt: today };
  if (item) {
    for (const [key] of detailFields) defaultValues[key] = item[key]?.toString() ?? '';
  }
  const {
    register, control, setValue, clearErrors, handleSubmit, reset, setError,
    formState: { defaultValues: savedValues, isDirty, errors, isSubmitting },
  } = useForm({ defaultValues, resolver: zodResolver(createAutoSchema, undefined, { raw: true }) });
  const brandId = useWatch({ control, name: 'brandId' });
  const visibleModels = models.filter((model) => model.brandId === brandId);
  const brandProps = register('brandId');
  const purchaseMileageProps = register('purchaseMileage');
  const needsPurchaseConfirmation = errors.purchaseMileage?.type === 'HIGHER_MILEAGE_CONFIRMATION_REQUIRED';

  function resetPurchaseConfirmation() {
    setConfirmPurchase(false);
    if (needsPurchaseConfirmation) {
      clearErrors('purchaseMileage');
      clearErrors('root');
    }
  }

  function handlePurchaseMileageChange(event: ChangeEvent<HTMLInputElement>) {
    resetPurchaseConfirmation();
    void purchaseMileageProps.onChange(event);
  }

  function field(key: keyof AutoInput, label: string, options?: ComponentProps<'input'>, icon?: ReactNode) {
    return (
      <Field key={key} label={label} error={errors[key]?.message} icon={icon}>
        {(accessibility) => <input {...options} {...register(key)} {...accessibility} />}
      </Field>
    );
  }

  async function saveAuto(values: AutoInput, stay: boolean) {
    if (finishing || submitting.current) return;
    const payload: Record<string, unknown> = item
      ? Object.fromEntries(autoFields
        .filter((key) => key !== 'vin' && key !== 'startedAt' && values[key] !== savedValues?.[key])
        .map((key) => [key, values[key]]))
      : values;
    if (item && confirmPurchase && values.purchaseMileage !== '') {
      payload.confirmedPurchaseMileage = Number(values.purchaseMileage);
    }
    const hasFormChanges = !item || Object.keys(payload).length > 0;
    if (item && !hasFormChanges && !hasExtraChanges) return;
    submitting.current = true;
    setUnavailable(false);
    setSaveNotice('');
    try {
      await trackRequestLoading(async () => {
        let response: unknown;
        if (hasFormChanges) {
          response = await sendJson(item ? '/api/autos/' + item.id : '/api/autos', item ? 'PATCH' : 'POST', payload);
          setConfirmPurchase(false);
          if (item) reset(values);
        }
        if (item && hasExtraChanges && onSaveExtra) {
          await onSaveExtra();
        }
        if (stay) {
          submitting.current = false;
          setSaveNotice('Изменения сохранены.');
          router.refresh();
          return;
        }
        const targetHref = item
          ? '/garage/' + item.id
          : '/garage/' + autoIdSchema.parse(response && typeof response === 'object' && 'id' in response ? response.id : null);
        startNavigationLoading(targetHref);
        startTransition(() => {
          router.replace(targetHref);
          router.refresh();
        });
      });
    } catch (error) {
      submitting.current = false;
      setUnavailable(error instanceof RequestError && error.code === 'VIN_UNAVAILABLE');
      setError('root', { message: applyRequestError<AutoInput>(error, autoFields, setError) });
    }
  }

  function handleInvalid(invalid: FieldErrors<AutoInput>) {
    if (detailFields.some(([key]) => invalid[key])) setShowCharacteristics(true);
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    void handleSubmit((values) => saveAuto(values, false), handleInvalid)(event);
  }

  function handleSaveAndStay() {
    void handleSubmit((values) => saveAuto(values, true), handleInvalid)();
  }

  function handleBrandChange(event: ChangeEvent<HTMLSelectElement>) {
    void brandProps.onChange(event);
    setValue('modelId', '', { shouldDirty: true });
  }

  return <>
    <form noValidate onSubmit={handleFormSubmit}>
      <fieldset className={styles.formFields} disabled={finishing || isSubmitting || leaving}>
        <div className={styles.form}>
          {extraSection}
          <section className={styles.panel}>
            <h2>Автомобиль</h2>
            <div className={styles.grid}>
              {item ? <p className={styles.muted}>VIN {item.vin}</p> : field('vin', 'VIN', {
                maxLength: 17, autoCapitalize: 'characters', spellCheck: false, required: true,
              }, <Hash size={18} />)}
              {field('licensePlate', 'Гос. номер', {
                maxLength: 9, autoCapitalize: 'characters', spellCheck: false, placeholder: 'A123BC77', required: true,
              }, <RectangleHorizontal size={18} />)}
            </div>
            {item && <input type="hidden" {...register('vin')} />}
            <div className={styles.grid}>
              <Field label="Марка" error={errors.brandId?.message} icon={<CarFront size={18} />}>
                {(props) => <select {...props} {...brandProps} required onChange={handleBrandChange}>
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
              <Field label="Топливо" error={errors.fuelType?.message} icon={<Fuel size={18} />}>
                {(props) => <select {...props} {...register('fuelType')} required>
                  <option value="">Выберите топливо</option>
                  {autoFuelTypeIds.map((id) => <option key={id} value={id}>{autoFuelTypeNames[id]}</option>)}
                </select>}
              </Field>
            </div>
            <details
              open={showCharacteristics}
              onToggle={(event) => setShowCharacteristics(event.currentTarget.open)}
              className={styles.details}
            >
              <summary>Дополнительные характеристики</summary>
              <div className={styles.grid}>
                {detailFields.map(([name, label, inputMode]) => field(name, label, { inputMode }))}
              </div>
            </details>
          </section>
          <section className={styles.panel}>
            <h2>Владение</h2>
            <div className={styles.grid}>
              {item ? (
                <div className={styles.readonlyField}>
                  <p className={styles.muted}>
                    Дата приобретения: <strong>{formatCalendarDate(item.startedAt)}</strong>. Изменить дату начала владения можно только через поддержку
                    {supportEmail ? <> (<a href={'mailto:' + supportEmail}>{supportEmail}</a>)</> : ''}.
                  </p>
                  <input type="hidden" {...register('startedAt')} />
                </div>
              ) : (
                <Field label="Дата приобретения" error={errors.startedAt?.message}>
                  {(props) => <Controller name="startedAt" control={control} render={({ field }) =>
                    <DatePicker {...props} {...field} label="Дата приобретения" max={today} required
                      onChange={(value) => { resetPurchaseConfirmation(); field.onChange(value); }} />
                  } />}
                </Field>
              )}
              <Field label="Пробег при покупке, км" error={errors.purchaseMileage?.message} icon={<Gauge size={18} />}>
                {(props) => <input {...props} {...purchaseMileageProps} inputMode="numeric"
                  onChange={handlePurchaseMileageChange} />}
              </Field>
              {field('purchasePrice', 'Цена покупки, ₽', { inputMode: 'decimal' }, <Wallet size={18} />)}
              {field('nickname', 'Личное название')}
            </div>
            {needsPurchaseConfirmation && <label className={styles.check}>
              <input type="checkbox" checked={confirmPurchase}
                onChange={(event) => setConfirmPurchase(event.currentTarget.checked)} />
              Подтверждаю большее показание одометра
            </label>}
            <Field label="Описание" error={errors.description?.message}>
              {(props) => <textarea {...props} {...register('description')} maxLength={1000} rows={3} />}
            </Field>
          </section>
          {errors.root?.message && <p className={styles.notice} role="alert">
            {errors.root.message}
            {unavailable && supportEmail && <> <a href={'mailto:' + supportEmail}>Написать в поддержку</a></>}
          </p>}
          <Submit saving={isSubmitting || leaving} disabled={Boolean(item) && !isDirty && !hasExtraChanges} className={styles.submit}>
            {item ? 'Сохранить изменения' : <><Plus size={19} aria-hidden="true" /> Добавить автомобиль</>}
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
      autoChanges={isDirty || hasExtraChanges}
      saveNotice={saveNotice}
      onSaveAuto={handleSaveAndStay}
      onDiscardAuto={() => {
        reset();
        onDiscardExtra?.();
        setSaveNotice('Изменения отброшены.');
      }}
      onFinishingChange={setFinishing}
    />}
  </>;
}

type FinishInput = z.input<typeof finishOwnershipSchema>;

type FinishFormProps = {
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
};

function FinishForm({
  item, today, startedAt, finishing, savingAuto, autoChanges, saveNotice, onSaveAuto, onDiscardAuto, onFinishingChange,
}: FinishFormProps) {
  const router = useRouter();
  const { register, control, getValues, setValue, clearErrors, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { endedAt: today, saleMileage: '', salePrice: '', confirmedSaleMileage: null },
    resolver: zodResolver(finishOwnershipSchema, undefined, { raw: true }),
  });
  const mileage = register('saleMileage');
  const needsConfirmation = errors.saleMileage?.type === 'LOWER_MILEAGE_CONFIRMATION_REQUIRED';

  async function submitFinish(values: FinishInput) {
    if (autoChanges || savingAuto || finishing) return;
    onFinishingChange(true);
    try {
      await trackRequestLoading(async () => {
        await sendJson('/api/autos/' + item.id + '/ownerships/' + item.ownershipId + '/finish', 'POST', values);
        const targetHref = '/garage/' + item.id + '?ownershipId=' + item.ownershipId;
        startNavigationLoading(targetHref);
        router.replace(targetHref);
        router.refresh();
      });
    } catch (error) {
      setError('root', { message: applyRequestError<FinishInput>(error, ['endedAt', 'saleMileage', 'salePrice'], setError) });
      onFinishingChange(false);
    }
  }

  function handleMileageChange(event: ChangeEvent<HTMLInputElement>) {
    setValue('confirmedSaleMileage', null);
    if (needsConfirmation) {
      clearErrors('saleMileage');
      clearErrors('root');
    }
    void mileage.onChange(event);
  }

  return (
    <form noValidate onSubmit={handleSubmit(submitFinish)}>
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
              {(props) => <input {...props} {...mileage} inputMode="numeric" onChange={handleMileageChange} />}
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
            <Submit saving={finishing || isSubmitting} className={styles.submit}>Подтвердить завершение</Submit>
          </>}
        </div>
      </fieldset>
    </form>
  );
}
