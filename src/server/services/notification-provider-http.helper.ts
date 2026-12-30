import http from 'node:http';
import https from 'node:https';

import type {
  GotifyProviderConfig,
  WebhookProviderConfig
} from '#lib/domain/notification-provider';
import { assertAllowedHost, guardedLookup } from '#server/utils/outbound-guard';

export type ProviderSendResult = { success: boolean; error?: string };

export function buildWebhookHeaders(config: WebhookProviderConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...config.headers
  };

  if (config.authType === 'basic' && config.authCredentials?.username) {
    const auth = btoa(
      `${config.authCredentials.username}:${config.authCredentials.password ?? ''}`
    );
    headers['Authorization'] = `Basic ${auth}`;
  } else if (config.authType === 'bearer' && config.authCredentials?.token) {
    headers['Authorization'] = `Bearer ${config.authCredentials.token}`;
  } else if (config.authType === 'api-key' && config.authCredentials?.apiKey) {
    headers[config.authCredentials.apiKeyHeader || 'X-API-Key'] = config.authCredentials.apiKey;
  }

  return headers;
}

type OutboundRequest = { method: string; headers: Record<string, string>; body: string };

// node:http rather than fetch: it takes a lookup guard and does not follow redirects.
function send(url: string, { method, headers, body }: OutboundRequest) {
  const target = new URL(url);
  assertAllowedHost(target.hostname);
  const client = target.protocol === 'https:' ? https : http;

  return new Promise<http.IncomingMessage>((resolve, reject) => {
    client
      .request(
        target,
        { method, headers, lookup: guardedLookup, signal: AbortSignal.timeout(30_000) },
        (response) => {
          response.resume();
          resolve(response);
        }
      )
      .on('error', reject)
      .end(body);
  });
}

async function post(
  url: string,
  init: OutboundRequest,
  fallbackError: string
): Promise<ProviderSendResult> {
  try {
    const { statusCode = 0, statusMessage } = await send(url, init);

    return statusCode >= 200 && statusCode < 300
      ? { success: true }
      : { success: false, error: `HTTP ${statusCode}: ${statusMessage}` };
  } catch (error) {
    return { success: false, error: (error as Error).message || fallbackError };
  }
}

export function sendWebhook(
  config: WebhookProviderConfig,
  payload: Record<string, unknown>
): Promise<ProviderSendResult> {
  return post(
    config.url,
    {
      method: config.method,
      headers: buildWebhookHeaders(config),
      body: JSON.stringify({ ...payload, timestamp: new Date().toISOString() })
    },
    'Failed to send webhook'
  );
}

export function sendGotify(
  config: GotifyProviderConfig,
  title: string,
  message: string
): Promise<ProviderSendResult> {
  return post(
    `${config.serverUrl}/message?token=${config.appToken}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, message, priority: config.priority })
    },
    'Failed to send Gotify notification'
  );
}
