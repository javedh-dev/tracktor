import type { RequestHandler } from './$types';
import { z } from 'zod';
import { maintenanceTaskSchema } from '#lib/domain/maintenance-task';
import {
  getMaintenanceCatalogue,
  saveMaintenanceTask
} from '#server/services/maintenanceTaskService';
import { jsonResponse, parseBody, withRouteErrorHandling } from '#server/utils/route-handler';

export const GET: RequestHandler = () =>
  withRouteErrorHandling('Maintenance tasks GET error:', async () =>
    jsonResponse(await getMaintenanceCatalogue())
  );

export const POST: RequestHandler = (event) =>
  withRouteErrorHandling('Maintenance tasks POST error:', async () => {
    const input = await parseBody(event, maintenanceTaskSchema.extend({ vehicleId: z.uuid() }));
    return jsonResponse(await saveMaintenanceTask(input), undefined, { status: 201 });
  });
