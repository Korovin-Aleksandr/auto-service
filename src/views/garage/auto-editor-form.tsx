'use client';

import type { CatalogItem, CatalogModel, OwnedAuto } from '@/entities/auto';
import { StagedCoverField, useStagedCover } from '@/features/attachments';
import { AutoForms } from '@/features/auto';
import { RatingVisibilityToggle } from '@/features/gamification';

import styles from './garage.module.css';

type AutoEditorFormProps = {
  item: OwnedAuto;
  brands: CatalogItem[];
  models: CatalogModel[];
  today: string;
  supportEmail?: string;
};

export function AutoEditorForm({ item, brands, models, today, supportEmail }: AutoEditorFormProps) {
  const cover = useStagedCover({
    autoId: item.id,
    ownershipId: item.ownershipId,
    coverImageId: item.coverImageId,
  });

  return (
    <AutoForms
      key={item.ownershipId}
      item={item}
      brands={brands}
      models={models}
      today={today}
      supportEmail={supportEmail}
      extraSection={
        <>
          <section className={styles.panel}>
            <h2>Фото автомобиля</h2>
            <StagedCoverField autoId={item.id} ownershipId={item.ownershipId} controller={cover} />
          </section>
          <section className={styles.panel}>
            <h2>Квартальный рейтинг</h2>
            <RatingVisibilityToggle
              autoId={item.id}
              initialEnabled={item.ratingEnabled}
              disabled={item.status !== 'active'}
            />
          </section>
        </>
      }
      hasExtraChanges={cover.hasChanges}
      onSaveExtra={cover.commit}
      onDiscardExtra={cover.discard}
    />
  );
}
