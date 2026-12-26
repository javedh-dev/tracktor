import { defineEnvVars } from '@sveltejs/kit/env';

// All variables are optional; defaults live in #lib/config/env*.ts
const optional = (value: string | undefined) => value;

export const variables = defineEnvVars({
  TRACKTOR_DEMO_MODE: { public: true, schema: optional },
  TRACKTOR_DISABLE_AUTH: { public: true, schema: optional },
  APP_SECRET: { schema: optional },
  APP_VERSION: { schema: optional },
  BASE_URL: { schema: optional },
  CORS_ORIGINS: { schema: optional },
  DB_PATH: { schema: optional },
  FORCE_DATA_SEED: { schema: optional },
  HTTP_MODE: { schema: optional },
  LOG_DIR: { schema: optional },
  LOG_LEVEL: { schema: optional },
  LOG_REQUESTS: { schema: optional },
  NODE_ENV: { schema: optional },
  OIDC_ENABLED: { schema: optional },
  OIDC_ISSUER: { schema: optional },
  OIDC_CLIENT_ID: { schema: optional },
  OIDC_CLIENT_SECRET: { schema: optional },
  OIDC_REDIRECT_URI: { schema: optional },
  OIDC_SCOPES: { schema: optional },
  OIDC_DISABLE_LOCAL_AUTH: { schema: optional },
  RUNTIME: { schema: optional },
  UPLOADS_DIR: { schema: optional }
});
