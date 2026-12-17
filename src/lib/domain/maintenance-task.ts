import { addMonths, format, parseISO, subDays } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { z } from 'zod';

export const maintenanceTaskSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional()
});

const dateInterval = {
  months: z.number().int().min(1).max(1200),
  noticeDays: z.number().int().min(0).max(3650)
};
const odometerInterval = {
  distance: z.number().int().positive(),
  noticeDistance: z.number().int().nonnegative()
};

export const maintenanceRecurrenceSchema = z
  .discriminatedUnion('mode', [
    z.object({ mode: z.literal('none') }),
    z.object({ mode: z.literal('date'), ...dateInterval }),
    z.object({ mode: z.literal('odometer'), ...odometerInterval }),
    z.object({ mode: z.literal('either'), ...dateInterval, ...odometerInterval })
  ])
  .refine(
    (recurrence) => !('distance' in recurrence) || recurrence.noticeDistance < recurrence.distance,
    { path: ['noticeDistance'], message: 'Advance distance must be less than the interval.' }
  );

export type MaintenanceRecurrence = z.infer<typeof maintenanceRecurrenceSchema>;
export type MaintenanceTaskDetails = z.infer<typeof maintenanceTaskSchema>;

export interface MaintenanceTask {
  id: string;
  name: string;
  description: string | null;
}

type MaintenanceStatus = 'none' | 'upcoming' | 'due' | 'overdue';

export interface MaintenanceSchedule {
  taskId: string;
  vehicleId: string;
  recurrence: MaintenanceRecurrence;
  completionLogId: string | null;
  nextDate: string | null;
  nextOdometer: number | null;
  status: MaintenanceStatus;
  shouldNotify: boolean;
}

export interface MaintenanceCatalogue {
  tasks: MaintenanceTask[];
  schedules: MaintenanceSchedule[];
}

export function evaluateMaintenanceSchedule(
  recurrence: MaintenanceRecurrence,
  completion: { date: string; odometer: number } | null,
  currentOdometer: number,
  timezone: string,
  now = new Date()
): Pick<MaintenanceSchedule, 'nextDate' | 'nextOdometer' | 'status' | 'shouldNotify'> {
  if (!completion || recurrence.mode === 'none') {
    return { nextDate: null, nextOdometer: null, status: 'none', shouldNotify: false };
  }

  const today = formatInTimeZone(now, timezone, 'yyyy-MM-dd');
  const completionDay = /^\d{4}-\d{2}-\d{2}$/.test(completion.date)
    ? completion.date
    : formatInTimeZone(parseISO(completion.date), timezone, 'yyyy-MM-dd');
  const dueDay =
    'months' in recurrence ? addMonths(parseISO(completionDay), recurrence.months) : null;
  const dueDayText = dueDay ? format(dueDay, 'yyyy-MM-dd') : null;
  const nextOdometer = 'distance' in recurrence ? completion.odometer + recurrence.distance : null;
  const overdue =
    (dueDayText !== null && today > dueDayText) ||
    (nextOdometer !== null && currentOdometer > nextOdometer);
  const due = today === dueDayText || currentOdometer === nextOdometer;
  const shouldNotify =
    (dueDay !== null &&
      'noticeDays' in recurrence &&
      today >= format(subDays(dueDay, recurrence.noticeDays), 'yyyy-MM-dd')) ||
    (nextOdometer !== null &&
      'noticeDistance' in recurrence &&
      currentOdometer >= nextOdometer - recurrence.noticeDistance);

  return {
    nextDate: dueDayText ? fromZonedTime(dueDayText, timezone).toISOString() : null,
    nextOdometer,
    status: overdue ? 'overdue' : due ? 'due' : 'upcoming',
    shouldNotify
  };
}
