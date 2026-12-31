import type { RequestHandler } from './$types';
import { z } from 'zod';
import { maintenanceTaskSchema } from '#lib/domain/maintenance-task';
import {
  deleteMaintenanceTask,
  saveMaintenanceTask
} from '#server/services/maintenanceTaskService';
import { jsonResponse, parseBody, withRouteErrorHandling } from '#server/utils/route-handler';

export const PUT: RequestHandler = (event) =>
  withRouteErrorHandling('Maintenance task PUT error:', async () => {
    const input = await parseBody(
      event,
      maintenanceTaskSchema.extend({ vehicleId: z.uuid().optional() })
    );
    return jsonResponse(await saveMaintenanceTask(input, event.params.taskId));
  });

export const DELETE: RequestHandler = (event) =>
  withRouteErrorHandling('Maintenance task DELETE error:', async () =>
    jsonResponse(await deleteMaintenanceTask(event.params.taskId))
  );
