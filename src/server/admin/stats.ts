import 'server-only';

import { eq, isNotNull, sql } from 'drizzle-orm';

import type { AdminStatsDto } from '@/entities/admin';
import { getDb } from '@/server/db';
import {
  auto, autoEvent, autoOwnership, autoReport, expense, fuelRecord, user,
} from '@/server/db/schema';

export async function getAdminStats(): Promise<AdminStatsDto> {
  const db = getDb();
  const [
    [usersRow],
    [frozenRow],
    [adminsRow],
    [autosRow],
    [activeOwnershipsRow],
    [eventsRow],
    [fuelRow],
    [expensesRow],
    [reportsRow],
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(user),
    db.select({ count: sql<number>`count(*)::int` }).from(user).where(isNotNull(user.frozenAt)),
    db.select({ count: sql<number>`count(*)::int` }).from(user).where(eq(user.role, 'admin')),
    db.select({ count: sql<number>`count(*)::int` }).from(auto),
    db.select({ count: sql<number>`count(*)::int` }).from(autoOwnership).where(eq(autoOwnership.status, 'active')),
    db.select({ count: sql<number>`count(*)::int` }).from(autoEvent),
    db.select({ count: sql<number>`count(*)::int` }).from(fuelRecord),
    db.select({ count: sql<number>`count(*)::int` }).from(expense),
    db.select({ count: sql<number>`count(*)::int` }).from(autoReport),
  ]);

  return {
    usersTotal: usersRow?.count ?? 0,
    usersFrozen: frozenRow?.count ?? 0,
    adminsTotal: adminsRow?.count ?? 0,
    autosTotal: autosRow?.count ?? 0,
    activeOwnershipsTotal: activeOwnershipsRow?.count ?? 0,
    eventsTotal: eventsRow?.count ?? 0,
    fuelRecordsTotal: fuelRow?.count ?? 0,
    expensesTotal: expensesRow?.count ?? 0,
    reportsTotal: reportsRow?.count ?? 0,
  };
}
