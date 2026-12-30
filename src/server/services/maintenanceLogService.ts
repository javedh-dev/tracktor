import { and, eq, getTableColumns, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { maintenanceWriteSchema } from '#lib/domain/maintenance';
import type { MaintenanceRecurrence } from '#lib/domain/maintenance-task';
import { db } from '#server/db';
import * as schema from '#server/db/schema';
import { AppError, Status } from '#server/exceptions/AppError';
import logger from '#server/config/logger';
import { createOwnedEntityService } from '../utils/entity-service-factory';
import {
  assignMaintenanceTask,
  insertMaintenanceTask,
  type MaintenanceTransaction
} from './maintenanceTaskService';
import { syncVehicleNotifications } from './notificationService';
import { requireRecord } from './service-response.helper';

type MaintenanceLogPayload = Omit<z.infer<typeof maintenanceWriteSchema>, 'id' | 'vehicleId'>;
type MaintenanceLogRecord = typeof schema.maintenanceLogTable.$inferSelect;
const logs = schema.maintenanceLogTable;
const schedules = schema.maintenanceScheduleTable;

const { getById, remove } = createOwnedEntityService<MaintenanceLogPayload>({
  table: logs,
  entityName: 'Maintenance log'
});

export const getMaintenanceLogById = getById;

async function syncNotifications(vehicleId: string) {
  try {
    await syncVehicleNotifications(vehicleId);
  } catch (error) {
    logger.error('Failed to sync maintenance notifications', { vehicleId, error });
  }
}

async function resolveTask(
  tx: MaintenanceTransaction,
  vehicleId: string,
  { maintenanceTaskId, newTask }: Partial<MaintenanceLogPayload>,
  existingTaskId: string | null = null
) {
  if (newTask && maintenanceTaskId) {
    throw new AppError('Select an existing task or create a new task.', Status.BAD_REQUEST);
  }
  const taskId = newTask
    ? (await insertMaintenanceTask(tx, newTask)).id
    : maintenanceTaskId === undefined
      ? existingTaskId
      : maintenanceTaskId;
  if (taskId) await assignMaintenanceTask(tx, taskId, vehicleId);
  return taskId;
}

async function updateSchedule(
  tx: MaintenanceTransaction,
  record: MaintenanceLogRecord,
  recurrence: MaintenanceRecurrence | undefined,
  newRecord: boolean
) {
  if (!record.maintenanceTaskId) {
    if (recurrence) {
      throw new AppError('Recurrence requires a maintenance task.', Status.BAD_REQUEST);
    }
    return;
  }

  const scope = and(
    eq(schedules.vehicleId, record.vehicleId),
    eq(schedules.taskId, record.maintenanceTaskId)
  );
  const schedule = await tx.query.maintenanceScheduleTable.findFirst({ where: scope });
  if (!schedule) return;

  if (schedule.completionLogId !== record.id) {
    if (!newRecord && (!recurrence || schedule.completionLogId)) return;
    // Backfilled history may be linked without replacing a more recent completion.
    const newerRecord = await tx.query.maintenanceLogTable.findFirst({
      where: and(
        eq(logs.vehicleId, record.vehicleId),
        eq(logs.maintenanceTaskId, record.maintenanceTaskId),
        sql`(julianday(${logs.date}), ${logs.odometer}) > (julianday(${record.date}), ${record.odometer})`
      ),
      columns: { id: true }
    });
    if (newerRecord) return;
  }

  await tx
    .update(schedules)
    .set({ completionLogId: record.id, recurrence: recurrence ?? schedule.recurrence })
    .where(scope);
}

export async function addMaintenanceLog(
  vehicleId: string,
  { newTask, recurrence, maintenanceTaskId, ...data }: MaintenanceLogPayload
) {
  const record = await db.transaction(async (tx) => {
    requireRecord(
      await tx.query.vehicleTable.findFirst({ where: eq(schema.vehicleTable.id, vehicleId) }),
      'Vehicle not found'
    );
    const taskId = await resolveTask(tx, vehicleId, { newTask, maintenanceTaskId });
    const [inserted] = await tx
      .insert(logs)
      .values({ ...data, vehicleId, maintenanceTaskId: taskId })
      .returning();
    await updateSchedule(tx, inserted, recurrence, true);
    return inserted;
  });
  await syncNotifications(vehicleId);
  return record;
}

export async function updateMaintenanceLog(
  vehicleId: string,
  id: string,
  { newTask, recurrence, maintenanceTaskId, ...data }: Partial<MaintenanceLogPayload>
) {
  const record = await db.transaction(async (tx) => {
    const scope = and(eq(logs.vehicleId, vehicleId), eq(logs.id, id));
    const existing = requireRecord(
      await tx.query.maintenanceLogTable.findFirst({ where: scope }),
      `No Maintenance log found for id: ${id}`
    );
    const taskId = await resolveTask(
      tx,
      vehicleId,
      { newTask, maintenanceTaskId },
      existing.maintenanceTaskId
    );
    if (taskId !== existing.maintenanceTaskId) {
      await tx
        .update(schedules)
        .set({ completionLogId: null })
        .where(eq(schedules.completionLogId, id));
    }
    const [updated] = await tx
      .update(logs)
      .set({ ...data, maintenanceTaskId: taskId })
      .where(scope)
      .returning();
    await updateSchedule(tx, updated, recurrence, false);
    return updated;
  });
  await syncNotifications(vehicleId);
  return record;
}

export async function deleteMaintenanceLog(vehicleId: string, id: string) {
  const deleted = await remove(vehicleId, id);
  await syncNotifications(vehicleId);
  return deleted;
}

export const getMaintenanceLogs = async (vehicleId?: string) => {
  if (vehicleId) {
    const rows = await db
      .select({
        ...getTableColumns(logs),
        taskName: schema.maintenanceTaskTable.name
      })
      .from(logs)
      .leftJoin(
        schema.maintenanceTaskTable,
        eq(schema.maintenanceTaskTable.id, logs.maintenanceTaskId)
      )
      .where(eq(logs.vehicleId, vehicleId))
      .orderBy(logs.date, logs.odometer);
    return rows.map((r) => ({ ...r, date: new Date(r.date) }));
  }

  // Fleet mode: no cross-row derived metrics here (unlike fuel mileage), but
  // logs are still ordered per-vehicle so any future odometer-based
  // computation can rely on grouped, chronologically ordered rows.
  const rows = await db
    .select({
      ...getTableColumns(schema.maintenanceLogTable),
      taskName: schema.maintenanceTaskTable.name,
      vehicleMake: schema.vehicleTable.make,
      vehicleModel: schema.vehicleTable.model,
      vehiclePlate: schema.vehicleTable.licensePlate
    })
    .from(schema.maintenanceLogTable)
    .leftJoin(
      schema.maintenanceTaskTable,
      eq(schema.maintenanceTaskTable.id, logs.maintenanceTaskId)
    )
    .leftJoin(schema.vehicleTable, eq(schema.maintenanceLogTable.vehicleId, schema.vehicleTable.id))
    .orderBy(
      schema.maintenanceLogTable.vehicleId,
      schema.maintenanceLogTable.date,
      schema.maintenanceLogTable.odometer
    );

  return rows.map((r) => ({ ...r, date: new Date(r.date) }));
};
