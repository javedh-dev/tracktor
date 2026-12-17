import { z } from 'zod';
import {
  maintenanceRecurrenceSchema,
  maintenanceTaskSchema,
  type MaintenanceRecurrence,
  type MaintenanceTaskDetails
} from './maintenance-task';
import { apiDateString, dateStringForFormat } from './shared';

export interface MaintenanceLog {
  id: string | null;
  vehicleId: string;
  maintenanceTaskId?: string | null;
  taskName?: string | null;
  date: Date;
  odometer: number;
  serviceCenter: string;
  cost: number;
  notes: string | null;
  attachment: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  vehiclePlate?: string | null;
}

export type MaintenanceLogInput = MaintenanceLog & {
  newTask?: MaintenanceTaskDetails;
  recurrence?: MaintenanceRecurrence;
};

export const maintenanceSchema = z.object({
  id: z.string().nullable(),
  vehicleId: z.uuid(),
  maintenanceTaskId: z.uuid().nullable().optional(),
  date: apiDateString,
  odometer: z.number().positive(),
  serviceCenter: z
    .string()
    .min(2, 'It must be more than 1 character.')
    .max(50, 'It must be less than 50 characters.'),
  cost: z.float32().nonnegative(),
  notes: z.string().nullable(),
  attachment: z.string().nullable()
});

export const maintenanceWriteSchema = maintenanceSchema.extend({
  newTask: maintenanceTaskSchema.optional(),
  recurrence: maintenanceRecurrenceSchema.optional()
});

export const maintenanceFormSchema = (dateFormat: string) =>
  maintenanceSchema.extend({ date: dateStringForFormat(dateFormat) });

export type MaintenanceSchema = typeof maintenanceSchema;
