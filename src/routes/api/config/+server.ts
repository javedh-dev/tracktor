import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { getAppConfigs, updateAppConfig } from '#server/services/configService';
import { jsonResponse, withRouteErrorHandling } from '#server/utils/route-handler';
import { SETTINGS_KEYS } from '#lib/helper/settings-form.helper';

export const GET: RequestHandler = async (event) => {
  return withRouteErrorHandling('Config GET error:', async () => {
    const result = await getAppConfigs();
    return jsonResponse(result);
  });
};

export const PUT: RequestHandler = async (event) => {
  return withRouteErrorHandling('Config PUT error:', async () => {
    // Use body from locals if available (from middleware), otherwise parse it
    const body = await event.request.json();

    // Validate that body is an array of config objects
    if (!Array.isArray(body)) {
      throw error(400, 'Request body must be an array of config objects');
    }

    // Stored keys stay writable because the settings page sends all of them back.
    const knownKeys = new Set([...SETTINGS_KEYS, ...(await getAppConfigs()).map((c) => c.key)]);

    // Validate each config object
    for (const config of body) {
      if (!config.key || typeof config.key !== 'string') {
        throw error(400, 'Each config object must have a valid key');
      }
      if (!knownKeys.has(config.key)) {
        throw error(400, `Unknown config key: ${config.key}`);
      }
      if (config.value === undefined || config.value === null) {
        throw error(400, 'Each config object must have a value');
      }
    }

    const result = await updateAppConfig(body);
    return jsonResponse(result);
  });
};
