import 'server-only';

import { isDeepStrictEqual } from 'node:util';

import { and, desc, eq, gte, ilike, lte, notInArray, or } from 'drizzle-orm';

import {
  mainEventCategories, type CreateEvent, type EditEvent, type EventDetails, type EventFilters,
  type EventItem, type EventSnapshot, type EventSummary,
} from '@/entities/auto-event';
import { getRecordAttachmentKeys, removeStorageKeys } from '@/server/attachments/service';
import { getDb, type Transaction } from '@/server/db';
import { autoEvent, eventItem, eventRevision, expense, user } from '@/server/db/schema';
import { syncEventExpense } from '@/server/expenses/event-expense';
import { evaluateGamification, syncAutoCurrentSeasonScore } from '@/server/gamification';
import { GarageError, inaccessible } from '@/server/garage/access';
import {
  assertCanMutateRecord, assertHistoryDate, canMutateRecord, clampRangeToOwnership, lockHistoryPeriod, staleRecord,
  type MileageScope, type OwnershipDateBounds,
} from '@/server/garage/history-access';
import { syncEventMileage } from '@/server/mileage/store';

const pageSize = 25;
const maxEventRevisions = 100;
const summarySelection = {
  id: autoEvent.id,
  categoryId: autoEvent.categoryId,
  title: autoEvent.title,
  eventDate: autoEvent.eventDate,
  mileage: autoEvent.mileage,
  workCost: expense.amount,
};
const snapshotSelection = {
  categoryId: autoEvent.categoryId,
  title: autoEvent.title,
  eventDate: autoEvent.eventDate,
  mileage: autoEvent.mileage,
  description: autoEvent.description,
  executionType: autoEvent.executionType,
  serviceCenterName: autoEvent.serviceCenterName,
  workCost: expense.amount,
};
const itemSelection = {
  itemId: eventItem.id,
  type: eventItem.type,
  name: eventItem.name,
  manufacturer: eventItem.manufacturer,
  partNumber: eventItem.partNumber,
  quantity: eventItem.quantity,
  description: eventItem.description,
};

export function scopedEvents(scope: MileageScope, eventId?: string) {
  return and(
    eq(autoEvent.autoId, scope.autoId), eq(autoEvent.ownershipId, scope.ownershipId),
    eventId ? eq(autoEvent.id, eventId) : undefined,
  );
}

export async function listEvents(scope: MileageScope, bounds: OwnershipDateBounds, filters: EventFilters) {
  const { category, from, to, minMileage, maxMileage, q, page } = filters;
  const effectiveRange = clampRangeToOwnership({ from, to }, bounds);
  if (!effectiveRange) return { events: [], hasNext: false };
  const pattern = q ? '%' + q.replace(/[\\%_]/g, '\\$&') + '%' : undefined;
  const rows = await getDb().select({ ...summarySelection, authorName: user.name }).from(autoEvent)
    .innerJoin(user, eq(user.id, autoEvent.authorId))
    .leftJoin(expense, eq(expense.eventId, autoEvent.id)).where(and(
    scopedEvents(scope),
    category === 'more' ? notInArray(autoEvent.categoryId, [...mainEventCategories])
      : category ? eq(autoEvent.categoryId, category) : undefined,
    gte(autoEvent.eventDate, effectiveRange.from),
    effectiveRange.to ? lte(autoEvent.eventDate, effectiveRange.to) : undefined,
    minMileage === undefined ? undefined : gte(autoEvent.mileage, minMileage),
    maxMileage === undefined ? undefined : lte(autoEvent.mileage, maxMileage),
    pattern ? or(ilike(autoEvent.title, pattern), ilike(autoEvent.description, pattern)) : undefined,
  )).orderBy(desc(autoEvent.eventDate), desc(autoEvent.createdAt), desc(autoEvent.id))
    .limit(pageSize + 1).offset((page - 1) * pageSize);
  const events: EventSummary[] = rows.slice(0, pageSize).map((row) => ({
    ...row, historical: row.eventDate < bounds.startedAt,
  }));
  return { events, hasNext: rows.length > pageSize };
}

function readItems(tx: Transaction, eventId: string) {
  return tx.select(itemSelection).from(eventItem).where(eq(eventItem.eventId, eventId)).orderBy(eventItem.position);
}

export async function readEvent(scope: MileageScope, startedAt: string, eventId: string): Promise<EventDetails> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx.select({
      ...snapshotSelection,
      id: autoEvent.id,
      authorId: autoEvent.authorId,
      authorName: user.name,
      version: autoEvent.version,
      createdAt: autoEvent.createdAt,
      updatedAt: autoEvent.updatedAt,
    })
      .from(autoEvent)
      .innerJoin(user, eq(user.id, autoEvent.authorId))
      .leftJoin(expense, eq(expense.eventId, autoEvent.id))
      .where(scopedEvents(scope, eventId));
    if (!row) throw inaccessible();
    const [items, revisions] = await Promise.all([
      readItems(tx, eventId),
      tx.select({
        id: eventRevision.id,
        revisionAuthorName: user.name,
        previousData: eventRevision.previousData,
        newData: eventRevision.newData,
        createdAt: eventRevision.createdAt,
      })
        .from(eventRevision)
        .innerJoin(user, eq(user.id, eventRevision.revisionAuthorId))
        .where(eq(eventRevision.eventId, eventId))
        .orderBy(desc(eventRevision.version))
        .limit(maxEventRevisions),
    ]);
    const { authorId, ...rest } = row;
    return {
      ...rest,
      items,
      historical: row.eventDate < startedAt,
      canEdit: canMutateRecord(scope.accessRole, authorId, scope.userId),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      revisions: revisions.map((revision) => ({
        ...revision,
        createdAt: revision.createdAt.toISOString(),
        previousData: { ...revision.previousData, workCost: revision.previousData.workCost ?? null },
        newData: { ...revision.newData, workCost: revision.newData.workCost ?? null },
      })),
    };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

function unexpectedItems() {
  return new GarageError(400, 'VALIDATION_ERROR', 'Проверьте работы и запчасти.', {
    items: ['Одна из позиций не относится к этой записи.'],
  });
}

async function saveItems(tx: Transaction, eventId: string, items: EditEvent['items'], previous: EventItem[] = []) {
  const existing = new Map(previous.map((item, position) => [item.itemId, { item, position }]));
  const kept = new Set(items.flatMap(({ itemId }) => itemId ? [itemId] : []));
  if ([...kept].some((id) => !existing.has(id))) throw unexpectedItems();

  const saved: EventItem[] = [];
  for (const [position, { itemId, ...values }] of items.entries()) {
    if (itemId) {
      const current = existing.get(itemId);
      if (current?.position !== position || !isDeepStrictEqual(current.item, { ...values, itemId })) {
        await tx.update(eventItem).set({ ...values, position })
          .where(and(eq(eventItem.eventId, eventId), eq(eventItem.id, itemId)));
      }
      saved.push({ ...values, itemId });
    } else {
      const [created] = await tx.insert(eventItem).values({ ...values, eventId, position }).returning(itemSelection);
      saved.push(created);
    }
  }
  if (previous.some((item) => !kept.has(item.itemId))) {
    await tx.delete(eventItem).where(and(eq(eventItem.eventId, eventId),
      kept.size ? notInArray(eventItem.id, [...kept]) : undefined));
  }
  return saved;
}

export async function addEvent(scope: MileageScope, data: CreateEvent) {
  assertHistoryDate(data.eventDate, 'eventDate');
  return getDb().transaction(async (tx) => {
    const period = await lockHistoryPeriod(tx, scope);
    assertHistoryDate(data.eventDate, 'eventDate', period.startedAt);
    const { requestId: id, items, confirmMileage, workCost, ...values } = data;
    const [existing] = await tx.select({ id: autoEvent.id }).from(autoEvent).where(scopedEvents(scope, id));
    if (existing) return { ...existing, unlockedAchievements: [] };

    const [created] = await tx.insert(autoEvent).values({
      ...values, id, autoId: scope.autoId, ownershipId: scope.ownershipId, authorId: scope.userId,
    }).onConflictDoNothing({ target: autoEvent.id }).returning({ id: autoEvent.id });
    if (!created) throw staleRecord();
    await syncEventMileage(tx, scope, id, values, confirmMileage);
    if (items.length) await saveItems(tx, id, items);
    if (workCost != null) await syncEventExpense(tx, scope, id, { ...values, workCost });
    const unlockedAchievements = await evaluateGamification(tx, { userId: scope.userId, autoId: scope.autoId });
    return { ...created, unlockedAchievements };
  });
}

export async function editEvent(scope: MileageScope, eventId: string, data: EditEvent) {
  assertHistoryDate(data.eventDate, 'eventDate');
  return getDb().transaction(async (tx) => {
    const period = await lockHistoryPeriod(tx, scope);
    assertHistoryDate(data.eventDate, 'eventDate', period.startedAt);
    const match = scopedEvents(scope, eventId);
    const [existing] = await tx.select({
      ...snapshotSelection,
      authorId: autoEvent.authorId,
      version: autoEvent.version,
    }).from(autoEvent)
      .leftJoin(expense, eq(expense.eventId, autoEvent.id)).where(match);
    if (!existing) throw inaccessible();
    assertCanMutateRecord(period.accessRole, existing.authorId, scope.userId);
    const { version, items, confirmMileage, workCost, ...values } = data;
    const { version: currentVersion, authorId: _authorId, ...previousFields } = existing;
    void _authorId;
    if (version !== currentVersion) throw staleRecord();

    const previousData: EventSnapshot = { ...previousFields, items: await readItems(tx, eventId) };
    const amount = workCost === undefined ? previousData.workCost : workCost;
    if (isDeepStrictEqual(previousData, { ...values, workCost: amount, items })) {
      return { unlockedAchievements: [] };
    }

    await syncEventMileage(tx, scope, eventId, values, confirmMileage);
    const savedItems = isDeepStrictEqual(items, previousData.items)
      ? previousData.items : await saveItems(tx, eventId, items, previousData.items);
    const newData: EventSnapshot = { ...values, workCost: amount, items: savedItems };
    if (amount !== previousData.workCost || (amount !== null && (
      values.title !== previousData.title || values.categoryId !== previousData.categoryId
      || values.eventDate !== previousData.eventDate
    ))) {
      await syncEventExpense(tx, scope, eventId, newData);
    }
    await tx.update(autoEvent).set({ ...values, version: version + 1 }).where(match);
    await tx.insert(eventRevision).values({
      eventId, revisionAuthorId: scope.userId, previousData, newData, version: version + 1,
    });
    const unlockedAchievements = await evaluateGamification(tx, { userId: scope.userId, autoId: scope.autoId });
    return { unlockedAchievements };
  });
}

export async function removeEvent(scope: MileageScope, eventId: string, version: number) {
  const keys = await getDb().transaction(async (tx) => {
    const period = await lockHistoryPeriod(tx, scope);
    const match = scopedEvents(scope, eventId);
    const [existing] = await tx.select({ version: autoEvent.version, authorId: autoEvent.authorId })
      .from(autoEvent).where(match);
    if (!existing) throw inaccessible();
    assertCanMutateRecord(period.accessRole, existing.authorId, scope.userId);
    if (existing.version !== version) throw staleRecord();
    const attachmentKeys = await getRecordAttachmentKeys(tx, { eventId });
    await tx.delete(autoEvent).where(match);
    await syncAutoCurrentSeasonScore(tx, scope.autoId);
    return attachmentKeys;
  });
  await removeStorageKeys(keys);
}
