import { requestAccess } from '#server/services/access';
import type { RequestHandler } from './$types';
import * as complianceService from '#server/services/complianceService';
import { complianceSchema } from '#lib/domain/compliance';
import { jsonResponse, withRouteErrorHandling } from '#server/utils/route-handler';

export const GET: RequestHandler = async (event) => {
  return withRouteErrorHandling('Compliance GET error:', async () => {
    const { complianceId } = event.params;
    const result = await complianceService.getComplianceDocumentById(
      requestAccess(event),
      event.params.id,
      complianceId
    );
    return jsonResponse(result);
  });
};

export const PUT: RequestHandler = async (event) => {
  return withRouteErrorHandling('Compliance PUT error:', async () => {
    const { id, complianceId } = event.params;
    const access = requestAccess(event);
    const existing = await complianceService.getComplianceDocumentById(access, id, complianceId);
    const body = complianceSchema.parse({
      ...existing,
      ...(await event.request.json()),
      id: complianceId,
      vehicleId: id
    });
    const { id: _, vehicleId: __, ...payload } = body;
    const result = await complianceService.updateComplianceDocument(
      access,
      id,
      complianceId,
      payload
    );
    return jsonResponse(result);
  });
};

export const DELETE: RequestHandler = async (event) => {
  return withRouteErrorHandling('Compliance DELETE error:', async () => {
    const { id, complianceId } = event.params;
    const result = await complianceService.deleteComplianceDocument(
      requestAccess(event),
      id,
      complianceId
    );
    return jsonResponse(result);
  });
};
