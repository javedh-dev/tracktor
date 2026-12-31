import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { db } from '#server/db';
import { notificationTable, vehicleTable } from '#server/db/schema';
import {
  evaluateMaintenanceSchedule,
  maintenanceRecurrenceSchema
} from '#lib/domain/maintenance-task';
import {
  addMaintenanceLog,
  deleteMaintenanceLog,
  getMaintenanceLogs,
  updateMaintenanceLog
} from '#server/services/maintenanceLogService';
import {
  deleteMaintenanceTask,
  getMaintenanceCatalogue,
  saveMaintenanceTask
} from '#server/services/maintenanceTaskService';
import {
  clearNotification,
  getNotifications,
  syncVehicleNotifications
} from '#server/services/notificationService';
import {
  buildExportData,
  importDataSet,
  resolveImportData
} from '#server/services/data-transfer.service';

vi.mock('#server/db', async () => {
  const { createClient } = await import('@libsql/client');
  const { drizzle } = await import('drizzle-orm/libsql');
  const schema = await import('#server/db/schema');
  const client = createClient({ url: ':memory:' });
  return { db: drizzle(client, { schema, casing: 'snake_case' }) };
});

vi.mock('#server/config/logger', () => ({ default: { error: vi.fn() } }));
vi.mock('#lib/config/env.server', () => ({ env: { APP_SECRET: '' } }));

const originalMaintenance = {
  date: '2025-01-31',
  odometer: 10_000,
  serviceCenter: 'Garage',
  cost: 139,
  notes: 'Original invoice',
  attachment: 'invoice.pdf'
};

let firstVehicle: string;
let secondVehicle: string;
let legacyLogId: string;

beforeAll(async () => {
  const migrations = 'src/server/db/migrations';
  const previous = await mkdtemp(join(tmpdir(), 'tracktor-289-migrations-'));
  try {
    const journal = JSON.parse(await readFile(join(migrations, 'meta/_journal.json'), 'utf8'));
    const featureIndex = journal.entries.findIndex((entry: { tag: string }) =>
      entry.tag.endsWith('_maintenance_task_catalogue')
    );
    expect(featureIndex).toBeGreaterThan(0);
    journal.entries = journal.entries.slice(0, featureIndex);
    await mkdir(join(previous, 'meta'));
    await writeFile(join(previous, 'meta/_journal.json'), JSON.stringify(journal));
    for (const { tag } of journal.entries) {
      await copyFile(join(migrations, `${tag}.sql`), join(previous, `${tag}.sql`));
    }
    await migrate(db, { migrationsFolder: previous });
    // Raw SQL: the current schema may have columns this older database lacks.
    firstVehicle = crypto.randomUUID();
    secondVehicle = crypto.randomUUID();
    await db.run(
      sql`insert into vehicles (id, make, model, year, created_at, updated_at)
        values (${firstVehicle}, 'Volvo', '240', 1990, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
        (${secondVehicle}, 'Saab', '900', 1992, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
    );
    legacyLogId = crypto.randomUUID();
    await db.run(
      sql`insert into maintenance_logs
        (id, vehicle_id, date, odometer, service_center, cost, notes, attachment, created_at, updated_at)
        values (${legacyLogId}, ${firstVehicle}, ${originalMaintenance.date},
        ${originalMaintenance.odometer}, ${originalMaintenance.serviceCenter}, ${originalMaintenance.cost},
        ${originalMaintenance.notes}, ${originalMaintenance.attachment}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
    );
    await db.insert(notificationTable).values({
      vehicleId: firstVehicle,
      type: 'information',
      source: 'user',
      message: 'Keep me',
      dueDate: '2026-01-01'
    });

    await migrate(db, { migrationsFolder: migrations });
  } finally {
    await rm(previous, { recursive: true, force: true });
  }
});

afterAll(() => db.$client.close());

it('clamps a month-end date and evaluates the first threshold in the configured time zone', () => {
  const recurrence = {
    mode: 'either',
    months: 1,
    noticeDays: 2,
    distance: 500,
    noticeDistance: 50
  } as const;
  const completion = { date: '2028-01-31T23:10:00Z', odometer: 2_000 };
  expect(
    evaluateMaintenanceSchedule(
      recurrence,
      completion,
      2_450,
      'America/New_York',
      new Date('2028-02-01')
    )
  ).toEqual({
    nextDate: '2028-02-29T05:00:00.000Z',
    nextOdometer: 2_500,
    status: 'upcoming',
    shouldNotify: true
  });
  expect(
    evaluateMaintenanceSchedule(
      recurrence,
      completion,
      2_500,
      'America/New_York',
      new Date('2028-02-01')
    ).status
  ).toBe('due');
  expect(
    evaluateMaintenanceSchedule(
      recurrence,
      completion,
      2_000,
      'America/New_York',
      new Date('2028-02-29T04:59:00Z')
    ).status
  ).toBe('upcoming');
  expect(
    evaluateMaintenanceSchedule(
      recurrence,
      completion,
      2_000,
      'America/New_York',
      new Date('2028-02-29T05:00:00Z')
    ).status
  ).toBe('due');
  expect(
    maintenanceRecurrenceSchema.safeParse({ mode: 'odometer', distance: 100, noticeDistance: 100 })
      .success
  ).toBe(false);
});

it('preserves legacy data, keeps each vehicle schedule independent and restores the catalogue from export', async () => {
  expect(await getMaintenanceLogs(firstVehicle)).toEqual([
    expect.objectContaining({
      id: legacyLogId,
      maintenanceTaskId: null,
      attachment: 'invoice.pdf',
      cost: 139
    })
  ]);
  expect(await getNotifications(firstVehicle)).toEqual([
    expect.objectContaining({ message: 'Keep me', dueDate: '2026-01-01' })
  ]);

  const recurrence = { mode: 'date', months: 36, noticeDays: 7 } as const;
  const completed = await addMaintenanceLog(firstVehicle, {
    ...originalMaintenance,
    date: '2026-01-31',
    odometer: 20_000,
    newTask: { name: 'Battery', description: '12 V' },
    recurrence
  });
  const taskId = completed.maintenanceTaskId!;
  await saveMaintenanceTask({ vehicleId: secondVehicle, name: 'Battery replacement' }, taskId);
  await addMaintenanceLog(secondVehicle, {
    ...originalMaintenance,
    maintenanceTaskId: taskId,
    recurrence: { mode: 'odometer', distance: 50_000, noticeDistance: 500 }
  });
  await updateMaintenanceLog(firstVehicle, legacyLogId, {
    maintenanceTaskId: taskId,
    recurrence: { mode: 'none' }
  });
  await addMaintenanceLog(firstVehicle, {
    ...originalMaintenance,
    date: '2025-11-02',
    maintenanceTaskId: taskId,
    recurrence: { mode: 'none' }
  });

  const catalogue = await getMaintenanceCatalogue();
  expect(catalogue.tasks).toEqual([
    expect.objectContaining({ id: taskId, name: 'Battery replacement' })
  ]);
  expect(catalogue.schedules).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        vehicleId: firstVehicle,
        recurrence,
        nextDate: '2029-01-31T00:00:00.000Z'
      }),
      expect.objectContaining({ vehicleId: secondVehicle, nextOdometer: 60_000 })
    ])
  );
  expect(await getMaintenanceLogs(firstVehicle)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: legacyLogId,
        maintenanceTaskId: taskId,
        taskName: 'Battery replacement',
        notes: 'Original invoice',
        attachment: 'invoice.pdf'
      })
    ])
  );
  await expect(deleteMaintenanceTask(taskId)).rejects.toMatchObject({ status: 409 });

  const backup = await buildExportData(false);
  await importDataSet(await resolveImportData({ encrypted: false, data: backup.data }));
  expect(await getMaintenanceCatalogue()).toEqual(catalogue);

  await deleteMaintenanceLog(firstVehicle, completed.id);
  expect(
    (await getMaintenanceCatalogue()).schedules.find(
      (schedule) => schedule.vehicleId === firstVehicle
    )
  ).toMatchObject({
    completionLogId: null,
    nextDate: null
  });
});

it('replaces acknowledged odometer alerts only after the next completed record', async () => {
  const [{ id: vehicleId }] = await db
    .insert(vehicleTable)
    .values({ make: 'Toyota', model: 'Corolla', year: 2020, odometer: 20_000 })
    .returning();
  const first = await addMaintenanceLog(vehicleId, {
    ...originalMaintenance,
    newTask: { name: 'Oil' },
    recurrence: { mode: 'odometer', distance: 5_000, noticeDistance: 500 }
  });
  const readAlert = async () => (await getNotifications(vehicleId))[0];
  const alert = await readAlert();
  expect(alert).toMatchObject({
    dueDate: null,
    message: 'Maintenance reminder: Oil (Due: 15,000 km)'
  });
  await clearNotification(alert.id);
  await syncVehicleNotifications(vehicleId);
  expect(await readAlert()).toBeUndefined();
  expect(
    (await getMaintenanceCatalogue()).schedules.find((schedule) => schedule.vehicleId === vehicleId)
  ).toMatchObject({
    completionLogId: first.id,
    nextOdometer: 15_000
  });

  const second = await addMaintenanceLog(vehicleId, {
    ...originalMaintenance,
    maintenanceTaskId: first.maintenanceTaskId,
    date: '2025-08-31',
    odometer: 15_000
  });
  expect((await readAlert()).id).not.toBe(alert.id);
  expect(
    (await getMaintenanceCatalogue()).schedules.find((schedule) => schedule.vehicleId === vehicleId)
  ).toMatchObject({
    completionLogId: second.id,
    nextOdometer: 20_000
  });
});
