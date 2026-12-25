import 'server-only';

import { asc, eq } from 'drizzle-orm';
import { cacheLife, cacheTag, revalidateTag } from 'next/cache';
import type { z } from 'zod';

import type { createCatalogSchema, editCatalogSchema } from '@/entities/auto';
import { recordAdminAudit } from '@/server/admin/audit';
import { getDb } from '@/server/db';
import { autoBrand, autoModel } from '@/server/db/schema';

import { GarageError, inaccessible, requireAdmin, type GarageActor } from './access';

export async function listBrands() {
  'use cache';
  cacheLife('hours');
  cacheTag('catalog-brands');
  return getDb().select({ id: autoBrand.id, name: autoBrand.name }).from(autoBrand)
    .orderBy(asc(autoBrand.name));
}

export async function listModels(brandId?: string) {
  'use cache';
  cacheLife('hours');
  cacheTag('catalog-models');
  return getDb().select({ id: autoModel.id, name: autoModel.name, brandId: autoModel.brandId }).from(autoModel)
    .where(brandId ? eq(autoModel.brandId, brandId) : undefined).orderBy(asc(autoModel.name));
}

function slugFor(name: string) {
  return name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

export async function saveCatalogItem(
  actor: GarageActor,
  item: z.output<typeof createCatalogSchema> | z.output<typeof editCatalogSchema>,
) {
  requireAdmin(actor);
  const db = getDb();
  const values = { name: item.name, slug: slugFor(item.name) };
  try {
    const saved = await db.transaction(async (tx) => {
      if ('id' in item) {
        const updated = item.kind === 'brand'
          ? await tx.update(autoBrand).set(values).where(eq(autoBrand.id, item.id)).returning({ id: autoBrand.id })
          : await tx.update(autoModel).set(values).where(eq(autoModel.id, item.id)).returning({ id: autoModel.id });
        if (!updated.length) throw inaccessible();
        await recordAdminAudit(tx, actor, {
          action: 'catalog.update',
          targetType: 'catalog',
          targetId: updated[0].id,
          summary: `Переименован элемент справочника (${item.kind === 'brand' ? 'марка' : 'модель'}): ${item.name}`,
          details: { kind: item.kind, name: item.name },
        });
        return updated[0];
      }
      const [created] = item.kind === 'brand'
        ? await tx.insert(autoBrand).values(values).returning({ id: autoBrand.id })
        : await tx.insert(autoModel).values({ ...values, brandId: item.brandId }).returning({ id: autoModel.id });
      await recordAdminAudit(tx, actor, {
        action: 'catalog.create',
        targetType: 'catalog',
        targetId: created.id,
        summary: `Добавлен элемент справочника (${item.kind === 'brand' ? 'марка' : 'модель'}): ${item.name}`,
        details: { kind: item.kind, name: item.name, ...('brandId' in item ? { brandId: item.brandId } : {}) },
      });
      return created;
    });
    revalidateTag(item.kind === 'brand' ? 'catalog-brands' : 'catalog-models', { expire: 0 });
    return saved;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : null;
    if (code === '23505') {
      throw new GarageError(409, 'CATALOG_CONFLICT', 'Похожее название уже есть в справочнике.', {
        name: ['Введите другое название.'],
      });
    }
    if (code === '23503') throw inaccessible();
    throw error;
  }
}
