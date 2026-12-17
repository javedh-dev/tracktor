import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { idColumn, timestamps } from './audit';

export const maintenanceTaskTable = sqliteTable('maintenance_tasks', {
  ...idColumn,
  name: text().notNull(),
  description: text(),
  ...timestamps
});
