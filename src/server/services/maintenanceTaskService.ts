import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '#server/db';
import {
  configTable,
  fuelLogTable,
  maintenanceLogTable,
  maintenanceScheduleTable,
  maintenanceTaskTable,
  vehicleTable
} from '#server/db/schema';
import { AppError, Status } from '#server/exceptions/AppError';
import { computeLatestOdometer } from '#lib/domain/fuel/mileage';
import {
  evaluateMaintenanceSchedule,
  type MaintenanceCatalogue,
  type MaintenanceTaskDetails
} from '#lib/domain/maintenance-task';
import { requireRecord } from './service-response.helper';

export type MaintenanceTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function insertMaintenanceTask(
  tx: MaintenanceTransaction,
  { name, description }: MaintenanceTaskDetails
) {
  const [task] = await tx
    .insert(maintenanceTaskTable)
    .values({ name, description: description || null })
    .returning();
  return task;
}

export async function assignMaintenanceTask(
  tx: MaintenanceTransaction,
  taskId: string,
  vehicleId: string
) {
  requireRecord(
    await tx.query.maintenanceTaskTable.findFirst({ where: eq(maintenanceTaskTable.id, taskId) }),
    'Maintenance task not found'
  );
  requireRecord(
    await tx.query.vehicleTable.findFirst({ where: eq(vehicleTable.id, vehicleId) }),
    'Vehicle not found'
  );
  await tx.insert(maintenanceScheduleTable).values({ taskId, vehicleId }).onConflictDoNothing();
}

export function saveMaintenanceTask(
  { vehicleId, ...details }: MaintenanceTaskDetails & { vehicleId?: string },
  id?: string
) {
  return db.transaction(async (tx) => {
    const task = id
      ? requireRecord(
          (
            await tx
              .update(maintenanceTaskTable)
              .set({ name: details.name, description: details.description || null })
              .where(eq(maintenanceTaskTable.id, id))
              .returning()
          )[0],
          'Maintenance task not found'
        )
      : await insertMaintenanceTask(tx, details);

    if (vehicleId) await assignMaintenanceTask(tx, task.id, vehicleId);
    return task;
  });
}

export function deleteMaintenanceTask(id: string) {
  return db.transaction(async (tx) => {
    const history = await tx.query.maintenanceLogTable.findFirst({
      where: eq(maintenanceLogTable.maintenanceTaskId, id),
      columns: { id: true }
    });
    if (history) {
      throw new AppError(
        'Maintenance tasks with linked history cannot be deleted.',
        Status.CONFLICT
      );
    }

    return requireRecord(
      (await tx.delete(maintenanceTaskTable).where(eq(maintenanceTaskTable.id, id)).returning())[0],
      'Maintenance task not found'
    );
  });
}

export async function getMaintenanceSchedules(
  vehicleId?: string,
  database: typeof db | MaintenanceTransaction = db
) {
  const rows = await database
    .select({
      taskId: maintenanceScheduleTable.taskId,
      vehicleId: maintenanceScheduleTable.vehicleId,
      recurrence: maintenanceScheduleTable.recurrence,
      completionLogId: maintenanceScheduleTable.completionLogId,
      name: maintenanceTaskTable.name,
      completion: {
        date: maintenanceLogTable.date,
        odometer: maintenanceLogTable.odometer
      },
      vehicleOdometer: vehicleTable.odometer,
      maxFuelOdometer: sql<number | null>`(
        select max(${fuelLogTable.odometer}) from ${fuelLogTable}
        where ${fuelLogTable.vehicleId} = ${maintenanceScheduleTable.vehicleId}
      )`,
      maxMaintenanceOdometer: sql<number | null>`(
        select max(history.odometer) from ${maintenanceLogTable} as history
        where history.vehicle_id = ${maintenanceScheduleTable.vehicleId}
      )`
    })
    .from(maintenanceScheduleTable)
    .innerJoin(maintenanceTaskTable, eq(maintenanceTaskTable.id, maintenanceScheduleTable.taskId))
    .innerJoin(vehicleTable, eq(vehicleTable.id, maintenanceScheduleTable.vehicleId))
    .leftJoin(
      maintenanceLogTable,
      and(
        eq(maintenanceLogTable.id, maintenanceScheduleTable.completionLogId),
        eq(maintenanceLogTable.vehicleId, maintenanceScheduleTable.vehicleId),
        eq(maintenanceLogTable.maintenanceTaskId, maintenanceScheduleTable.taskId)
      )
    )
    .where(vehicleId ? eq(maintenanceScheduleTable.vehicleId, vehicleId) : undefined);

  if (rows.length === 0) return [];

  const configs = await database
    .select()
    .from(configTable)
    .where(inArray(configTable.key, ['timezone', 'unitOfDistance']));
  const timezone = configs.find((config) => config.key === 'timezone')?.value || 'UTC';
  const unitOfDistance =
    configs.find((config) => config.key === 'unitOfDistance')?.value || 'kilometer';
  const now = new Date();

  return rows.map(
    ({ completion, vehicleOdometer, maxFuelOdometer, maxMaintenanceOdometer, ...row }) => ({
      ...row,
      ...evaluateMaintenanceSchedule(
        row.recurrence,
        completion,
        computeLatestOdometer(vehicleOdometer, maxFuelOdometer, maxMaintenanceOdometer),
        timezone,
        now
      ),
      unitOfDistance,
      timezone
    })
  );
}

export async function getMaintenanceCatalogue(): Promise<MaintenanceCatalogue> {
  const [tasks, schedules] = await Promise.all([
    db
      .select({
        id: maintenanceTaskTable.id,
        name: maintenanceTaskTable.name,
        description: maintenanceTaskTable.description
      })
      .from(maintenanceTaskTable)
      .orderBy(maintenanceTaskTable.name),
    getMaintenanceSchedules()
  ]);
  return { tasks, schedules };
}
