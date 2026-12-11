import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_SOURCES,
  NOTIFICATION_TYPES
} from '#lib/domain/notification';
import { and, asc, desc, eq, getTableColumns, inArray, isNull, sql } from 'drizzle-orm';

import { db } from '#server/db';
import * as schema from '#server/db/schema';
import {
  formatDate,
  formatExpiryMessage,
  formatReminderMessage,
  getDaysUntil,
  isReminderAvailable,
  NOTIFICATION_TYPE_META,
  sortNotificationsByDueDate,
  type GeneratedNotification
} from './notification-service.helper';
import { AppError, Status } from '#server/exceptions/AppError';
import { getMaintenanceSchedules, type MaintenanceTransaction } from './maintenanceTaskService';

type NotificationType = keyof typeof NOTIFICATION_TYPES;
type NotificationSource = keyof typeof NOTIFICATION_SOURCES;
type NotificationChannel = keyof typeof NOTIFICATION_CHANNELS;

async function buildReminderNotifications(
  tx: MaintenanceTransaction,
  vehicleId: string
): Promise<GeneratedNotification[]> {
  const reminders = await tx.query.reminderTable.findMany({
    where: (reminder, { and, eq }) =>
      and(eq(reminder.vehicleId, vehicleId), eq(reminder.isCompleted, false))
  });

  return reminders
    .filter((reminder) => isReminderAvailable(new Date(reminder.dueDate), reminder.remindSchedule))
    .map((reminder) => {
      const dueDate = new Date(reminder.dueDate);

      return {
        vehicleId,
        type: 'reminder',
        channel: NOTIFICATION_TYPE_META.reminder.channel,
        message: formatReminderMessage(reminder.type, reminder.note, dueDate),
        source: 'system',
        dueDate: dueDate.toISOString(),
        notificationKey: `reminder:${reminder.id}:${reminder.remindSchedule}`
      };
    });
}

async function buildComplianceNotifications(
  tx: MaintenanceTransaction,
  vehicleId: string
): Promise<GeneratedNotification[]> {
  const documents = await tx.query.complianceDocumentTable.findMany({
    where: (doc, { eq }) => eq(doc.vehicleId, vehicleId)
  });

  return documents
    .filter((doc) => doc.endDate)
    .flatMap((doc) => {
      const expiryDate = new Date(doc.endDate!);
      const daysUntilExpiry = getDaysUntil(expiryDate);

      if (daysUntilExpiry > 30) {
        return [];
      }

      return {
        vehicleId,
        type: 'compliance' as const,
        channel: NOTIFICATION_TYPE_META.compliance.channel,
        message: formatExpiryMessage(
          `${doc.type.charAt(0).toUpperCase()}${doc.type.slice(1)} document`,
          doc.documentNumber,
          daysUntilExpiry
        ),
        source: 'system' as const,
        dueDate: expiryDate.toISOString(),
        notificationKey: `compliance:${doc.id}:${doc.endDate}`
      };
    });
}

async function buildMaintenanceNotifications(
  tx: MaintenanceTransaction,
  vehicleId: string
): Promise<GeneratedNotification[]> {
  const schedules = await getMaintenanceSchedules(vehicleId, tx);

  return schedules
    .filter((schedule) => schedule.shouldNotify)
    .map((schedule) => {
      const thresholds = [];
      if (schedule.nextDate) thresholds.push(formatDate(schedule.nextDate, schedule.timezone));
      if (schedule.nextOdometer !== null) {
        thresholds.push(
          new Intl.NumberFormat('en-US', {
            style: 'unit',
            unit: schedule.unitOfDistance === 'mile' ? 'mile' : 'kilometer'
          }).format(schedule.nextOdometer)
        );
      }

      return {
        vehicleId,
        type: 'reminder',
        channel: NOTIFICATION_TYPE_META.reminder.channel,
        message: `Maintenance reminder: ${schedule.name} (Due: ${thresholds.join(' or ')})`,
        source: 'system',
        dueDate: schedule.nextOdometer === null ? schedule.nextDate : null,
        notificationKey: `maintenance-task:${vehicleId}:${schedule.taskId}:${schedule.completionLogId}`
      };
    });
}

async function buildAvailableNotifications(
  tx: MaintenanceTransaction,
  vehicleId: string
): Promise<GeneratedNotification[]> {
  const options = await tx
    .select()
    .from(schema.configTable)
    .where(inArray(schema.configTable.key, ['featureCompliance', 'featureMaintenance']));
  const enabled = (key: string) => options.find((option) => option.key === key)?.value !== 'false';

  const reminders = await buildReminderNotifications(tx, vehicleId);
  const compliance = enabled('featureCompliance')
    ? await buildComplianceNotifications(tx, vehicleId)
    : [];
  const maintenance = enabled('featureMaintenance')
    ? await buildMaintenanceNotifications(tx, vehicleId)
    : [];
  return sortNotificationsByDueDate([...reminders, ...compliance, ...maintenance]);
}

async function removeStaleNotifications(
  tx: MaintenanceTransaction,
  vehicleId: string,
  activeKeys: Set<string>
): Promise<void> {
  const existingNotifications = await tx.query.notificationTable.findMany({
    where: (notification, { and, eq }) =>
      and(eq(notification.vehicleId, vehicleId), eq(notification.source, 'system'))
  });

  const staleIds = existingNotifications
    .filter(
      (notification) =>
        !notification.notificationKey || !activeKeys.has(notification.notificationKey)
    )
    .map((notification) => notification.id);

  if (staleIds.length === 0) {
    return;
  }

  await tx.delete(schema.notificationTable).where(inArray(schema.notificationTable.id, staleIds));
}

export async function syncVehicleNotifications(vehicleId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const notifications = await buildAvailableNotifications(tx, vehicleId);
    const activeKeys = new Set(notifications.map((n) => n.notificationKey));

    if (notifications.length > 0) {
      await tx
        .insert(schema.notificationTable)
        .values(
          notifications.map((n) => ({
            vehicleId: n.vehicleId,
            type: n.type,
            channel: n.channel,
            message: n.message,
            source: n.source,
            dueDate: n.dueDate,
            notificationKey: n.notificationKey,
            isRead: false,
            clearedAt: null
          }))
        )
        .onConflictDoUpdate({
          target: schema.notificationTable.notificationKey,
          set: {
            type: sql.raw('excluded.type'),
            channel: sql.raw('excluded.channel'),
            message: sql.raw('excluded.message'),
            dueDate: sql.raw('excluded.due_date')
          }
        });
    }

    await removeStaleNotifications(tx, vehicleId, activeKeys);
  });
}

export async function syncAllNotifications(): Promise<void> {
  const vehicles = await db.query.vehicleTable.findMany();

  for (const vehicle of vehicles) {
    await syncVehicleNotifications(vehicle.id);
  }
}

export const getNotifications = async (vehicleId: string) => {
  const notifications = await db.query.notificationTable.findMany({
    where: (notification, { and, eq, isNull }) =>
      and(eq(notification.vehicleId, vehicleId), isNull(notification.clearedAt)),
    orderBy: (notification, { asc, desc }) => [
      asc(notification.isRead),
      asc(notification.dueDate),
      desc(notification.created_at)
    ]
  });

  return notifications;
};

/** Fleet-wide notification list, with vehicle fields joined in for display. */
export const getAllNotifications = async () => {
  const rows = await db
    .select({
      ...getTableColumns(schema.notificationTable),
      vehicleMake: schema.vehicleTable.make,
      vehicleModel: schema.vehicleTable.model,
      vehiclePlate: schema.vehicleTable.licensePlate
    })
    .from(schema.notificationTable)
    .leftJoin(schema.vehicleTable, eq(schema.notificationTable.vehicleId, schema.vehicleTable.id))
    .where(isNull(schema.notificationTable.clearedAt))
    .orderBy(
      asc(schema.notificationTable.isRead),
      asc(schema.notificationTable.dueDate),
      desc(schema.notificationTable.created_at)
    );

  return rows;
};

export const getPendingNotificationsForChannels = async (channels: NotificationChannel[]) => {
  const notifications = await db.query.notificationTable.findMany({
    where: (notification, { and, eq, inArray, isNull }) =>
      and(
        inArray(notification.channel, channels),
        eq(notification.isRead, false),
        isNull(notification.clearedAt)
      ),
    orderBy: (notification, { asc }) => [asc(notification.dueDate), asc(notification.created_at)]
  });

  return notifications;
};

export const getActiveNotificationsForChannels = async (channels: NotificationChannel[]) => {
  const notifications = await db.query.notificationTable.findMany({
    where: (notification, { and, inArray, isNull }) =>
      and(inArray(notification.channel, channels), isNull(notification.clearedAt)),
    orderBy: (notification, { asc }) => [asc(notification.dueDate), asc(notification.created_at)]
  });

  return notifications;
};

export const clearNotification = async (notificationId: string) => {
  const existingNotification = await db.query.notificationTable.findFirst({
    where: (notification, { eq }) => eq(notification.id, notificationId)
  });

  if (!existingNotification) {
    throw new AppError('Notification not found.', Status.NOT_FOUND);
  }

  if (existingNotification.channel === 'alert') {
    throw new AppError('Alert notifications cannot be cleared.', Status.BAD_REQUEST);
  }

  const clearedNotifications = await db
    .update(schema.notificationTable)
    .set({ clearedAt: new Date().toISOString() })
    .where(eq(schema.notificationTable.id, notificationId))
    .returning();

  return clearedNotifications[0];
};

export const markNotificationAsRead = async (notificationId: string) => {
  const updatedNotification = await db
    .update(schema.notificationTable)
    .set({ isRead: true })
    .where(eq(schema.notificationTable.id, notificationId))
    .returning();

  if (updatedNotification.length === 0) {
    throw new AppError('Notification not found.', Status.NOT_FOUND);
  }

  return updatedNotification[0];
};

export const markAllNotificationsAsRead = async (vehicleId: string) => {
  const updatedNotifications = await db
    .update(schema.notificationTable)
    .set({ isRead: true })
    .where(
      and(
        eq(schema.notificationTable.vehicleId, vehicleId),
        eq(schema.notificationTable.isRead, false)
      )
    )
    .returning();

  return updatedNotifications;
};
