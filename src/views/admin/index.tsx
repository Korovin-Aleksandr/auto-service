import type { CatalogItem, CatalogModel } from '@/entities/auto';
import { CatalogForm } from '@/features/catalog';

import styles from './admin.module.css';
import { CatalogControls } from './catalog-controls';

type CatalogManagerProps = {
  brands: CatalogItem[];
  models: CatalogModel[];
};

export function CatalogManager({ brands, models }: CatalogManagerProps) {
  return (
    <div className={styles.page}>
      <h1>Справочник автомобилей</h1>
      <section className={styles.panel}>
        <h2>Добавить марку</h2>
        <CatalogForm kind="brand" />
      </section>
      <CatalogControls brands={brands} models={models} />
    </div>
  );
}
