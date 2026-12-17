import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { MaintenanceRecurrence } from '#lib/domain/maintenance-task';
import { maintenanceLogTable } from './maintenance-logs';
import { maintenanceTaskTable } from './maintenance-task';
import { vehicleTable } from './vehicle';

export const maintenanceScheduleTable = sqliteTable(
  'maintenance_schedules',
  {
    taskId: text()
      .notNull()
      .references(() => maintenanceTaskTable.id, { onDelete: 'cascade' }),
    vehicleId: text()
      .notNull()
      .references(() => vehicleTable.id, { onDelete: 'cascade' }),
    completionLogId: text().references(() => maintenanceLogTable.id, { onDelete: 'set null' }),
    recurrence: text({ mode: 'json' })
      .$type<MaintenanceRecurrence>()
      .notNull()
      .default({ mode: 'none' })
  },
  (table) => [primaryKey({ columns: [table.vehicleId, table.taskId] })]
);
