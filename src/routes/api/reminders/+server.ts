import { and, eq } from 'drizzle-orm';
import { db } from '#server/db/index';
import * as schema from '#server/db/schema/index';
import { requestAccess, requireVehicle, vehicleScope } from '#server/services/access';
import { jsonResponse, withRouteErrorHandling } from '#server/utils/route-handler';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
  return withRouteErrorHandling('Reminders GET error:', async () => {
    const access = requestAccess(event);
    const { searchParams } = event.url;
    const type = searchParams.get('type');
    const status = searchParams.get('status');
    const vehicleId = searchParams.get('vehicleId');

    const conditions = [vehicleScope(schema.reminderTable.vehicleId, access)];

    if (vehicleId) {
      await requireVehicle(access, vehicleId);
      conditions.push(eq(schema.reminderTable.vehicleId, vehicleId));
    }
    if (type && type !== 'all') {
      conditions.push(eq(schema.reminderTable.type, type));
    }
    if (status === 'completed') {
      conditions.push(eq(schema.reminderTable.isCompleted, true));
    } else if (status === 'upcoming') {
      conditions.push(eq(schema.reminderTable.isCompleted, false));
    }
    // No status param: return reminders of every completion state — this is
    // the generic list used by the reminder store (fleet or scoped), not just
    // the ad-hoc upcoming/completed split on the /reminders page.

    const reminders = await db
      .select({
        id: schema.reminderTable.id,
        vehicleId: schema.reminderTable.vehicleId,
        type: schema.reminderTable.type,
        note: schema.reminderTable.note,
        dueDate: schema.reminderTable.dueDate,
        isCompleted: schema.reminderTable.isCompleted,
        remindSchedule: schema.reminderTable.remindSchedule,
        recurrenceType: schema.reminderTable.recurrenceType,
        recurrenceInterval: schema.reminderTable.recurrenceInterval,
        recurrenceEndDate: schema.reminderTable.recurrenceEndDate,
        vehicleMake: schema.vehicleTable.make,
        vehicleModel: schema.vehicleTable.model,
        vehiclePlate: schema.vehicleTable.licensePlate
      })
      .from(schema.reminderTable)
      .leftJoin(schema.vehicleTable, eq(schema.reminderTable.vehicleId, schema.vehicleTable.id))
      .where(and(...conditions))
      .orderBy(schema.reminderTable.dueDate);

    return jsonResponse(reminders);
  });
};
