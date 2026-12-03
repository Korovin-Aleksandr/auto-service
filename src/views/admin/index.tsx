'use client';

import { useState, type ChangeEvent } from 'react';

import type { CatalogItem, CatalogModel } from '@/entities/auto';
import { CatalogForm } from '@/features/catalog';
import { Field } from '@/shared/ui/form-field';

import styles from './admin.module.css';

type CatalogManagerProps = {
  brands: CatalogItem[];
  models: CatalogModel[];
};

export function CatalogManager({ brands, models }: CatalogManagerProps) {
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [selectedModelId, setSelectedModelId] = useState('');
  const brand = brands.find((item) => item.id === selectedBrandId);
  const visibleModels = models.filter((item) => item.brandId === selectedBrandId);
  const model = visibleModels.find((item) => item.id === selectedModelId);

  function handleBrandSelect(event: ChangeEvent<HTMLSelectElement>) {
    setSelectedBrandId(event.target.value);
    setSelectedModelId('');
  }

  return <div className={styles.page}>
    <h1>Справочник автомобилей</h1>
    <section className={styles.panel}>
      <h2>Добавить марку</h2>
      <CatalogForm kind="brand" />
    </section>
    <section className={styles.panel}>
      <h2>Марки и модели</h2>
      <Field label="Марка">
        {(props) => <select {...props} value={selectedBrandId} onChange={handleBrandSelect}>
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
